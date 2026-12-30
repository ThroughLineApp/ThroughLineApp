# import_pac_data.py
# Downloads FEC bulk PAC-to-candidate data and loads into Supabase
# Run: python import_pac_data.py
# NEVER commit this file to GitHub

import urllib.request
import zipfile
import io
import csv
import json
import urllib.parse
import http.client
import ssl
from collections import defaultdict

import os

def _load_env(path=".env.local"):
    env = {}
    try:
        with open(path) as f:
            for line in f:
                line = line.strip()
                if not line or line.startswith("#") or "=" not in line:
                    continue
                k, _, val = line.partition("=")
                env[k.strip()] = val.strip().strip('"').strip("'")
    except FileNotFoundError:
        pass
    for k, val in os.environ.items():
        env.setdefault(k, val)
    return env

_env = _load_env()
SUPABASE_URL = _env.get("NEXT_PUBLIC_SUPABASE_URL", "")
SUPABASE_KEY = _env.get("SUPABASE_SERVICE_ROLE_KEY", "")
if not SUPABASE_URL or not SUPABASE_KEY:
    raise SystemExit("Missing " + ", ".join(k for k, v in {"SUPABASE_URL": SUPABASE_URL, "SUPABASE_KEY": SUPABASE_KEY}.items() if not v) + " in .env.local")

# FEC itpas2.txt column indices (pipe-delimited, 22 cols)
# [0]  CMTE_ID        — PAC/committee making the contribution
# [1]  AMNDT_IND
# [2]  RPT_TP
# [3]  TRANSACTION_PGI — election cycle, e.g. "P2024"
# [4]  IMAGE_NUM
# [5]  TRANSACTION_TP  — type: 24K, 24C, 24E, 24Z, etc.
# [6]  ENTITY_TP
# [7]  NAME            — recipient campaign name
# [8]  CITY
# [9]  STATE
# [10] ZIP_CODE
# [11] EMPLOYER
# [12] OCCUPATION
# [13] TRANSACTION_DT  — date MMDDYYYY
# [14] TRANSACTION_AMT — amount
# [15] OTHER_ID
# [16] CAND_ID         — FEC candidate ID, e.g. "S4WV00159"
# [17] TRAN_ID
# [18] FILE_NUM
# [19] MEMO_CD
# [20] MEMO_TEXT
# [21] SUB_ID

# Keep these codes in sync with lib/donorIndustries.js.
CATCODE5_TO_DIMENSION = {
    "E1100": "climate", "E1110": "climate", "E1120": "climate",
    "E1140": "climate", "E1150": "climate", "E1160": "climate",
    "E1200": "climate", "E1210": "climate",
    "E1500": "climate", "E1510": "climate", "E1520": "climate",
    "E1600": "climate", "E1610": "climate", "E1620": "climate",
    "H4300": "healthcare", "H4400": "healthcare", "H4500": "healthcare",
    "H2100": "healthcare", "H3700": "healthcare",
    "D2000": "foreign", "D3000": "foreign", "D5000": "foreign",
    "J6100": "guns", "J6200": "guns",
    "F2500": "economic", "F2600": "economic", "F2700": "economic",
    "F1100": "economic", "F2000": "economic",
    "G7000": "criminal",
    "H5100": "education", "H5300": "education",
    "C6000": "tech", "C6200": "tech", "C5120": "tech",
    "C4100": "tech", "C4300": "tech",
    "B2000": "housing", "F4600": "housing", "F4100": "housing",
}

CATCODE3_TO_DIMENSION = {
    "F07": "economic", "F03": "economic", "F04": "economic",
    "F05": "economic", "F06": "economic", "F09": "economic",
    "F10": "economic", "F11": "economic", "F13": "economic",
    "H01": "healthcare", "H02": "healthcare", "H03": "healthcare",
    "H04": "healthcare",
    "E01": "climate", "E04": "climate", "E08": "climate",
    "E09": "climate", "E10": "climate", "E12": "climate",
    "E07": "climate",
    "D01": "foreign", "D02": "foreign", "D03": "foreign",
    "W04": "education", "W08": "education",
    "Q12": "guns", "Q13": "guns",
    "C02": "housing",
    "B12": "tech", "B13": "tech", "B09": "tech", "B08": "tech",
    "Q16": "voting", "Z02": "voting",
    "P01": "economic", "P02": "economic", "P03": "economic",
    "P04": "economic", "P05": "economic",
}

STATE_MAP = {
    "alabama":"AL","alaska":"AK","arizona":"AZ","arkansas":"AR",
    "california":"CA","colorado":"CO","connecticut":"CT","delaware":"DE",
    "florida":"FL","georgia":"GA","hawaii":"HI","idaho":"ID",
    "illinois":"IL","indiana":"IN","iowa":"IA","kansas":"KS",
    "kentucky":"KY","louisiana":"LA","maine":"ME","maryland":"MD",
    "massachusetts":"MA","michigan":"MI","minnesota":"MN","mississippi":"MS",
    "missouri":"MO","montana":"MT","nebraska":"NE","nevada":"NV",
    "new hampshire":"NH","new jersey":"NJ","new mexico":"NM","new york":"NY",
    "north carolina":"NC","north dakota":"ND","ohio":"OH","oklahoma":"OK",
    "oregon":"OR","pennsylvania":"PA","rhode island":"RI","south carolina":"SC",
    "south dakota":"SD","tennessee":"TN","texas":"TX","utah":"UT",
    "vermont":"VT","virginia":"VA","washington":"WA","west virginia":"WV",
    "wisconsin":"WI","wyoming":"WY"
}

NAME_SUFFIXES = {"jr", "sr", "ii", "iii", "iv", "jr.", "sr.", "esq"}

def strip_suffix(name):
    parts = name.strip().split()
    while parts and parts[-1].lower().rstrip(".") in NAME_SUFFIXES:
        parts.pop()
    return " ".join(parts)

def map_catcode_to_dimension(catcode):
    if not catcode:
        return None
    catcode = catcode.strip()
    if catcode in CATCODE5_TO_DIMENSION:
        return CATCODE5_TO_DIMENSION[catcode]
    prefix = catcode[:3]
    if prefix in CATCODE3_TO_DIMENSION:
        return CATCODE3_TO_DIMENSION[prefix]
    return None

def parse_date(mmddyyyy):
    """Convert MMDDYYYY → YYYY-MM-DD, return '' on failure."""
    s = mmddyyyy.strip()
    if len(s) == 8:
        return f"{s[4:8]}-{s[0:2]}-{s[2:4]}"
    return ""

def download_zip(url):
    print(f"  Downloading {url}...")
    with urllib.request.urlopen(url) as response:
        return response.read()

def supabase_request(method, path, data=None):
    parsed = urllib.parse.urlparse(SUPABASE_URL)
    host = parsed.netloc
    ctx = ssl.create_default_context()
    conn = http.client.HTTPSConnection(host, context=ctx)
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    body = json.dumps(data).encode() if data else None
    conn.request(method, f"/rest/v1/{path}", body=body, headers=headers)
    resp = conn.getresponse()
    result = resp.read()
    conn.close()
    return resp.status, result

def supabase_upsert(path, data):
    parsed = urllib.parse.urlparse(SUPABASE_URL)
    host = parsed.netloc
    ctx = ssl.create_default_context()
    conn = http.client.HTTPSConnection(host, context=ctx)
    headers = {
        "apikey": SUPABASE_KEY,
        "Authorization": f"Bearer {SUPABASE_KEY}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }
    body = json.dumps(data).encode() if data else None
    conn.request(
        "POST",
        f"/rest/v1/{path}?on_conflict=politician_id,pac_id,cycle,recipient_fec_candidate_id",
        body=body,
        headers=headers,
    )
    resp = conn.getresponse()
    result = resp.read()
    conn.close()
    return resp.status, result

def load_politicians():
    print("Loading politicians from Supabase...")
    status, data = supabase_request(
        "GET",
        "politicians?select=id,name,bioguide_id,state,chamber,slug&is_current=eq.true&limit=600"
    )
    politicians = json.loads(data)
    print(f"  Loaded {len(politicians)} politicians")
    return politicians

def load_fec_candidate_ids():
    """
    Download FEC candidate master for multiple cycles (2020, 2022, 2024)
    so we capture senators on all 6-year rotation schedules.
    Returns candidates_by_key (last_state_office → cand_id) and fec_ids dict.
    """
    candidates_by_key = {}
    fec_ids = {}

    cycles = [
        ("2024", "https://cg-519a459a-0ea3-42c2-b7bc-fa1143481f74.s3-us-gov-west-1.amazonaws.com/bulk-downloads/2024/cn24.zip"),
        ("2022", "https://cg-519a459a-0ea3-42c2-b7bc-fa1143481f74.s3-us-gov-west-1.amazonaws.com/bulk-downloads/2022/cn22.zip"),
        ("2020", "https://cg-519a459a-0ea3-42c2-b7bc-fa1143481f74.s3-us-gov-west-1.amazonaws.com/bulk-downloads/2020/cn20.zip"),
    ]

    for cycle_label, url in cycles:
        print(f"Downloading FEC candidate master ({cycle_label})...")
        try:
            zip_bytes = download_zip(url)
        except Exception as e:
            print(f"  Skipping {cycle_label}: {e}")
            continue

        with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
            filename = z.namelist()[0]
            with z.open(filename) as f:
                reader = csv.reader(io.TextIOWrapper(f, encoding="latin-1"), delimiter="|")
                count = 0
                for row in reader:
                    if len(row) < 6:
                        continue
                    cand_id = row[0].strip()
                    name = row[1].strip()
                    office = row[5].strip()
                    state = row[4].strip()
                    if office not in ("H", "S"):
                        continue
                    if cand_id not in fec_ids:
                        fec_ids[cand_id] = {"name": name, "state": state, "office": office}
                    last_raw = name.split(",")[0].strip().lower()
                    key = f"{last_raw}_{state}_{office}"
                    if key not in candidates_by_key:
                        candidates_by_key[key] = cand_id
                        count += 1
        print(f"  Added {count} new entries from {cycle_label}")

    print(f"  Total FEC candidates indexed: {len(fec_ids)}")
    return candidates_by_key, fec_ids

def load_fec_crosswalk():
    path = os.path.join(os.path.dirname(__file__), "data", "fecCandidateIds.json")
    with open(path) as handle:
        return json.load(handle)

def verified_fec_ids(pol, crosswalk):
    row = crosswalk.get(pol.get("bioguide_id") or "")
    if not row:
        return []
    office = "S" if pol.get("chamber") == "Senate" else "H"
    ids = [str(candidate_id) for candidate_id in (row.get("fec_ids") or []) if str(candidate_id).startswith(office)]
    if ids:
        return ids
    fec = row.get("fec")
    return [str(fec)] if fec else []

def match_politicians_to_fec(politicians, fec_by_key, fec_by_id):
    matched = {}
    unmatched = []
    crosswalk = load_fec_crosswalk()

    for pol in politicians:
        fec_ids = verified_fec_ids(pol, crosswalk)
        if fec_ids:
            for fec_cand_id in fec_ids:
                matched[fec_cand_id] = pol
        else:
            unmatched.append(f"{pol['name']} (no verified FEC candidate ID)")
    print(f"  Matched {len(matched)} of {len(politicians)} politicians to FEC IDs")
    if unmatched[:8]:
        print(f"  Sample unmatched:")
        for u in unmatched[:8]:
            print(f"    {u}")
    return matched

def match_politicians_to_fec_by_name(politicians, fec_by_key, fec_by_id):
    matched = {}
    unmatched = []

    for pol in politicians:
        office = "S" if pol["chamber"] == "Senate" else "H"

        raw_state = pol["state"]
        if len(raw_state) > 2:
            state = STATE_MAP.get(raw_state.lower(), raw_state[:2].upper())
        else:
            state = raw_state.upper()

        # Build a list of last name candidates to try
        name_parts = pol["name"].split()
        last_candidates = []

        # Strip trailing suffixes
        suffixes = {"jr.", "sr.", "ii", "iii", "iv", "jr", "sr"}
        clean_parts = [p for p in name_parts if p.lower().rstrip(".") not in suffixes]

        # Try full last word
        last_candidates.append(clean_parts[-1].lower())

        # Try compound: last two words joined (e.g. "Cortez Masto")
        if len(clean_parts) >= 2:
            last_candidates.append(f"{clean_parts[-2]} {clean_parts[-1]}".lower())

        # Try hyphenated variants
        for candidate in list(last_candidates):
            if "-" in candidate:
                last_candidates.append(candidate.replace("-", " "))
                last_candidates.append(candidate.replace("-", ""))

        fec_cand_id = None
        matched_key = None
        for last in last_candidates:
            key = f"{last}_{state}_{office}"
            fec_cand_id = fec_by_key.get(key)
            if fec_cand_id:
                matched_key = key
                break

        if fec_cand_id:
            # Prefer exact office match to avoid key collisions
            # e.g. "Ted Cruz" (Senate) and "Monica De La Cruz" (mislabeled as Senate) both → cruz_TX_S
            existing = matched.get(fec_cand_id)
            if not existing:
                matched[fec_cand_id] = pol
            else:
                # Keep whichever politician's name/chamber better fits the FEC office
                # FEC IDs starting with S = Senate, H = House
                fec_office = "Senate" if fec_cand_id.startswith("S") else "House"
                if pol["chamber"] == fec_office and existing["chamber"] != fec_office:
                    matched[fec_cand_id] = pol
        else:
            unmatched.append(f"{pol['name']} (tried: {last_candidates[0]}, state: {state}, office: {office})")

    print(f"  Matched {len(matched)} of {len(politicians)} politicians to FEC IDs")
    if unmatched[:8]:
        print(f"  Sample unmatched:")
        for u in unmatched[:8]:
            print(f"    {u}")
    return matched

def load_pac_contributions(matched_politicians):
    print("Downloading PAC contributions (pas224.zip) — 24MB, takes ~30 seconds...")
    zip_bytes = download_zip(
        "https://cg-519a459a-0ea3-42c2-b7bc-fa1143481f74.s3-us-gov-west-1.amazonaws.com/bulk-downloads/2024/pas224.zip"
    )
    contributions = []
    skipped_type = 0

    with zipfile.ZipFile(io.BytesIO(zip_bytes)) as z:
        filename = z.namelist()[0]
        print(f"  File inside zip: {filename}")
        with z.open(filename) as f:
            reader = csv.reader(io.TextIOWrapper(f, encoding="latin-1"), delimiter="|")
            for row in reader:
                if len(row) < 17:
                    continue

                pac_id       = row[0].strip()   # CMTE_ID
                trans_type   = row[5].strip()    # TRANSACTION_TP
                fec_cand_id  = row[16].strip()   # CAND_ID
                cycle_raw    = row[3].strip()     # e.g. "P2024"
                date_raw     = row[13].strip()    # MMDDYYYY
                amount_raw   = row[14].strip()    # TRANSACTION_AMT

                # Only direct contributions / coordinated / in-kind
                if trans_type not in ("24K", "24C", "24E", "24Z"):
                    skipped_type += 1
                    continue
                memo = row[19].strip().upper() if len(row) > 19 else ""
                if memo == "X":
                    continue

                pol = matched_politicians.get(fec_cand_id)
                if not pol:
                    continue

                try:
                    amount = float(amount_raw)
                except (ValueError, TypeError):
                    amount = 0
                if amount <= 0:
                    continue

                # Normalize "P2024", "G2024", "R2022" → just the 4-digit year
                cycle = cycle_raw[-4:] if len(cycle_raw) >= 4 and cycle_raw[-4:].isdigit() else cycle_raw
                if cycle.isdigit() and int(cycle) % 2 == 1:
                    cycle = str(int(cycle) + 1)
                date_iso = parse_date(date_raw)
                # Undated non-memo independent expenditures count as Outside.
                # Cycle comes from the report period, or from the receipt date
                # when the report period is missing. See lib/donorAttribution.js.
                if not date_iso:
                    if trans_type != "24E":
                        continue
                    image = row[4].strip() if len(row) > 4 else ""
                    if len(image) >= 8 and image[:8].isdigit():
                        date_iso = f"{image[0:4]}-{image[4:6]}-{image[6:8]}"
                    if not (len(cycle_raw) >= 4 and cycle_raw[-4:].isdigit()) and date_iso:
                        year = int(date_iso[0:4])
                        cycle = str(year if year % 2 == 0 else year + 1)

                contributions.append({
                    "politician_id": pol["id"],
                    "pac_id":        pac_id,
                    "amount":        amount,
                    "date_raw":      date_iso,
                    "catcode":       "",
                    "dimension":     None,
                    "cycle":         cycle,
                    "recipient_fec_candidate_id": fec_cand_id,
                    "kind":          trans_type,
                })

    print(f"  Found {len(contributions)} PAC contributions to our politicians")
    print(f"  Skipped {skipped_type} rows with other transaction types")
    return contributions

def save_to_supabase(contributions):
    if not contributions:
        print("No contributions to save.")
        return

    # One row per member, donor, cycle, and recipient candidate ID.
    by_key = defaultdict(lambda: {
        "total": 0, "count": 0, "date": "",
        "politician_id": "", "pac_id": "", "catcode": "",
        "dimension": None, "cycle": "", "recipient_fec_candidate_id": "",
        "outside": 0, "direct": 0, "party": 0
    })
    for c in contributions:
        key = f"{c['politician_id']}_{c['pac_id']}_{c['cycle']}_{c['recipient_fec_candidate_id']}"
        by_key[key]["total"]        += c["amount"]
        by_key[key]["count"]        += 1
        by_key[key]["politician_id"] = c["politician_id"]
        by_key[key]["pac_id"]        = c["pac_id"]
        by_key[key]["catcode"]       = c["catcode"]
        by_key[key]["dimension"]     = c["dimension"]
        by_key[key]["cycle"]         = c["cycle"]
        by_key[key]["recipient_fec_candidate_id"] = c["recipient_fec_candidate_id"]
        if c["kind"] == "24E":
            by_key[key]["outside"] += c["amount"]
        elif c["kind"] == "24C":
            by_key[key]["party"] += c["amount"]
        else:
            by_key[key]["direct"] += c["amount"]
        # Keep the most recent date
        if c["date_raw"] > by_key[key]["date"]:
            by_key[key]["date"] = c["date_raw"]

    rows = []
    for d in by_key.values():
        rows.append({
            "politician_id":      d["politician_id"],
            "pac_id":             d["pac_id"],
            "catcode":            d["catcode"],
            "dimension":          d["dimension"],
            "total_amount":       round(d["total"], 2),
            "contribution_count": d["count"],
            "cycle":              d["cycle"],
            "latest_date":        d["date"],
            "recipient_fec_candidate_id": d["recipient_fec_candidate_id"],
            "outside_amount":     round(d["outside"], 2),
            "direct_amount":      round(d["direct"], 2),
            "party_amount":       round(d["party"], 2),
        })

    print(f"  Saving {len(rows)} aggregated PAC donor records to Supabase...")
    BATCH = 100
    saved = 0
    errors = 0
    for i in range(0, len(rows), BATCH):
        batch = rows[i:i+BATCH]
        status, result = supabase_upsert("pac_donors", batch)
        if status in (200, 201):
            saved += len(batch)
        else:
            errors += len(batch)
            print(f"  Insert error (batch {i//BATCH}): {result[:300]}")
    print(f"  Saved {saved} records, {errors} errors")

def main():
    print("=" * 50)
    print("  THROUGHLINE PAC DATA IMPORTER")
    print("=" * 50)
    politicians = load_politicians()
    candidates_by_key, fec_ids = load_fec_candidate_ids()
    matched = match_politicians_to_fec(politicians, candidates_by_key, fec_ids)
    contributions = load_pac_contributions(matched)
    save_to_supabase(contributions)
    print("\n" + "=" * 50)
    print("  DONE")
    print("=" * 50)

if __name__ == "__main__":
    main()
