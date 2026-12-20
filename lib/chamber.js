// Chamber labels on feed cards and search results.
// Politicians.chamber is stored as "Senate" / "House". Older checks compared
// against lowercase "senate", so every senator rendered as House.

export function isSenateChamber(chamber) {
  const value = String(chamber || "").trim().toLowerCase();
  return value === "senate" || value === "sen" || value === "s";
}

export function isHouseChamber(chamber) {
  const value = String(chamber || "").trim().toLowerCase();
  return value === "house" || value === "rep" || value === "h" || value === "representative";
}

export function chamberLabel(chamber) {
  if (chamber == null || String(chamber).trim() === "") return "";
  if (isSenateChamber(chamber)) return "Senate";
  if (isHouseChamber(chamber)) return "House";
  const raw = String(chamber).trim();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function chamberAbbrev(chamber) {
  if (isSenateChamber(chamber)) return "Sen.";
  if (isHouseChamber(chamber)) return "Rep.";
  return "";
}
