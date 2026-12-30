# Net FEC committee-to-candidate gifts into one total per donor row.
#
# Memo code X is excluded. A refund, a void, or a 22Z reversal reduces the
# total even when the file stores that reversal as a positive amount.
# Negative amounts on 24K, 24C, 24E, and 24Z are kept and netted.
# A fully reversed gift stays as a row with total_amount 0. The row is not
# dropped, so a later correction can set an old positive total down to 0.

CONTRIBUTION_TYPES = ("24K", "24C", "24E", "24Z")
REFUND_TYPES = ("22Z",)


def signed_amount(trans_type, amount):
    kind = str(trans_type or "").strip().upper()
    try:
        value = float(amount)
    except (TypeError, ValueError):
        return None
    if kind in REFUND_TYPES:
        return -abs(value)
    if kind in CONTRIBUTION_TYPES:
        return value
    return None


def include_pas2_row(row):
    if not row or len(row) < 17:
        return False
    memo = row[19].strip().upper() if len(row) > 19 else ""
    if memo == "X":
        return False
    kind = row[5].strip().upper()
    if kind not in CONTRIBUTION_TYPES and kind not in REFUND_TYPES:
        return False
    signed = signed_amount(kind, row[14].strip() if len(row) > 14 else "")
    return signed is not None and signed != 0


def floor_amount(value):
    amount = round(float(value or 0), 2)
    return 0 if amount < 0 else amount


def election_cycle(election_code, file_cycle=None):
    raw = str(election_code or "").strip()
    year = raw[-4:] if len(raw) >= 4 else ""
    if year.isdigit():
        numeric = int(year)
        return str(numeric if numeric % 2 == 0 else numeric + 1)
    fallback = str(file_cycle or "").strip()
    return fallback or None


def add_gift(bucket, kind, signed):
    bucket["total"] = bucket.get("total", 0) + signed
    if signed > 0:
        bucket["count"] = bucket.get("count", 0) + 1
    if kind == "24E":
        bucket["outside"] = bucket.get("outside", 0) + signed
    elif kind == "24C":
        bucket["party"] = bucket.get("party", 0) + signed
    else:
        # 24K, 24Z, and 22Z refunds land on the direct total.
        bucket["direct"] = bucket.get("direct", 0) + signed
    return bucket


def finalized_bucket(bucket):
    # Floor each bucket, then add. Flooring the raw sum separately can leave
    # total smaller than direct + outside + party.
    outside = floor_amount(bucket.get("outside"))
    direct = floor_amount(bucket.get("direct"))
    party = floor_amount(bucket.get("party"))
    return {
        "total": round(outside + direct + party, 2),
        "count": int(bucket.get("count") or 0),
        "outside": outside,
        "direct": direct,
        "party": party,
    }
