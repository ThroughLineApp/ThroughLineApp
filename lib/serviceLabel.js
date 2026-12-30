function monthYear(value) {
  const day = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

function isFormerMember(politician, today = new Date()) {
  if (!politician) return false;
  if (politician.is_current === false) return true;
  const end = String(politician.served_until || "").slice(0, 10);
  if (!end) return false;
  return end < today.toISOString().slice(0, 10);
}

function formerMemberLabel(politician) {
  if (!isFormerMember(politician)) return null;
  const chamber = String(politician.chamber || "").toLowerCase();
  const role = chamber.includes("senate") ? "Former senator" : "Former representative";
  const until = monthYear(politician.served_until);
  return until ? `${role}. Served until ${until}` : role;
}

module.exports = { isFormerMember, formerMemberLabel, monthYear };
