// Seed public.pac_attributions from the FEC committee master.
// Usage: node scripts/seed-pac-attributions.js /tmp/fec/cm.txt
// Prints SQL batches. Curated overrides already in the table are left in place
// unless this script is followed by the migration upsert.

const fs = require("fs");
const { donationKindFromType, causeFromCommittee, whoTheyAre } = require("../lib/pacAttribution");

function sqlString(value) {
  if (value == null || value === "") return "NULL";
  return `'${String(value).replace(/'/g, "''")}'`;
}

function parseMaster(text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split("|");
    const committeeId = (parts[0] || "").trim().toUpperCase();
    if (!/^C\d{8}$/.test(committeeId)) continue;
    rows.push({
      committeeId,
      committeeName: (parts[1] || "").trim(),
      designation: (parts[8] || "").trim() || null,
      committeeType: (parts[9] || "").trim() || null,
      connectedOrganization: (() => {
        const value = (parts[13] || "").trim();
        return !value || /^none$/i.test(value) ? null : value;
      })(),
    });
  }
  return rows;
}

function insertSql(row) {
  const cause = causeFromCommittee(row);
  const kind = donationKindFromType(row.committeeType);
  return `(${sqlString(row.committeeId)}, ${sqlString(row.committeeName || row.committeeId)}, ${sqlString(row.connectedOrganization)}, ${sqlString(row.designation)}, ${sqlString(row.committeeType)}, ${sqlString(cause.industry)}, ${sqlString(cause.cause)}, ${sqlString(cause.causeLabel)}, ${sqlString(whoTheyAre(row, cause.causeLabel))}, ${sqlString(kind)}, 'fec_committee_master')`;
}

function main() {
  const file = process.argv[2];
  const idsFile = process.argv[3];
  if (!file || !idsFile) {
    console.error("Usage: node scripts/seed-pac-attributions.js cm.txt pac-ids.txt");
    process.exit(1);
  }
  const wanted = new Set(fs.readFileSync(idsFile, "utf8").split(/\s+/).filter(Boolean));
  const rows = parseMaster(fs.readFileSync(file, "utf8")).filter((row) => wanted.has(row.committeeId));
  const batchSize = 80;
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    console.log(`INSERT INTO public.pac_attributions (
  committee_id, committee_name, connected_organization, designation, committee_type,
  industry, cause, cause_label, who_they_are, donation_kind, source
) VALUES
${batch.map(insertSql).join(",\n")}
ON CONFLICT (committee_id) DO UPDATE SET
  committee_name = EXCLUDED.committee_name,
  connected_organization = COALESCE(public.pac_attributions.connected_organization, EXCLUDED.connected_organization),
  designation = EXCLUDED.designation,
  committee_type = EXCLUDED.committee_type,
  industry = COALESCE(public.pac_attributions.industry, EXCLUDED.industry),
  cause = COALESCE(public.pac_attributions.cause, EXCLUDED.cause),
  cause_label = COALESCE(public.pac_attributions.cause_label, EXCLUDED.cause_label),
  who_they_are = CASE WHEN public.pac_attributions.source = 'curated_override' THEN public.pac_attributions.who_they_are ELSE EXCLUDED.who_they_are END,
  donation_kind = EXCLUDED.donation_kind,
  source = CASE WHEN public.pac_attributions.source = 'curated_override' THEN public.pac_attributions.source ELSE EXCLUDED.source END,
  updated_at = now();`);
  }
  console.error(`rows ${rows.length}`);
}

main();
