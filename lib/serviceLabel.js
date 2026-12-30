function monthYear(value) {
  const day = String(value || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

function isFormerMember(politician) {
  if (!politician) return false;
  return politician.is_current === false;
}

function formerMemberLabel(politician) {
  if (!isFormerMember(politician)) return null;
  const chamber = String(politician.chamber || "").toLowerCase();
  const role = chamber.includes("senate") ? "Former senator" : "Former representative";
  const untilDay = String(politician.served_until || "").slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  const until = untilDay && untilDay <= today ? monthYear(untilDay) : null;
  if (!until) return role;
  const about = politician.served_until_provisional ? "about " : "";
  return `${role}. Served until ${about}${until}`;
}

module.exports = { isFormerMember, formerMemberLabel, monthYear };
