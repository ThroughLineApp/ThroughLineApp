import { isFiveDigitZip, readStoredZip, writeStoredZip } from "./heroSearch.js";

export function normalizeZip(value) {
  const zip = String(value || "").replace(/\D/g, "").slice(0, 5);
  return isFiveDigitZip(zip) ? zip : "";
}

export function resolveSavedZip(profile) {
  return normalizeZip(profile?.zip_code) || readStoredZip() || "";
}

export function repsFromLookup(data) {
  const reps = Array.isArray(data?.reps) && data.reps.length
    ? data.reps.filter(Boolean)
    : [...(data?.senators || []), data?.rep].filter(Boolean);
  if (data?.houseVacant || data?.houseMessage) {
    return [...reps, { vacant: true, name: data.houseMessage || "This House seat is currently vacant", chamber: "House" }];
  }
  return reps;
}

export async function persistZipForUser({ zip, user, supabase }) {
  const clean = normalizeZip(zip);
  if (!clean) return false;
  writeStoredZip(clean);
  if (!user?.id || !supabase) return true;
  const { data } = await supabase.auth.getSession();
  const token = data?.session?.access_token;
  if (!token) return true;
  const res = await fetch("/api/call/save-zip", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ zip_code: clean, user_id: user.id }),
  });
  return res.ok;
}
