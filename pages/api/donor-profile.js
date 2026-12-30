import supabase from "../../lib/supabase";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const politicianId = String(req.query.politician_id || "");
  const pacId = String(req.query.pac_id || "").toUpperCase();
  if (!/^[0-9a-f-]{36}$/i.test(politicianId) || !/^C\d{8}$/.test(pacId)) {
    return res.status(400).json({ error: "politician_id and pac_id are required" });
  }

  const { data: member } = await supabase.from("politicians").select("id, bioguide_id, chamber, fec_candidate_id, fec_candidate_ids").eq("id", politicianId).maybeSingle();
  const { donorVerifiedForMember } = require("../../lib/donorAttribution");
  const [{ data: donorRows }, { data: allDonorRows }, { data: events }, { data: attribution }] = await Promise.all([
    supabase.from("pac_donors").select("total_amount, latest_date, pac_name, recipient_fec_candidate_id").eq("politician_id", politicianId).eq("pac_id", pacId),
    supabase.from("pac_donors").select("total_amount, recipient_fec_candidate_id").eq("politician_id", politicianId),
    supabase.from("throughline_events").select("donation_date, donation_amount").eq("politician_id", politicianId).eq("donor_name", pacId).not("donation_date", "is", null).limit(40),
    supabase.from("pac_attributions").select("*").eq("committee_id", pacId).maybeSingle(),
  ]);

  const donor = (donorRows || []).find((row) => donorVerifiedForMember(row, member)) || null;
  const allDonors = (allDonorRows || []).filter((row) => donorVerifiedForMember(row, member));
  const totalAll = allDonors.reduce((sum, row) => sum + (Number(row.total_amount) || 0), 0);
  const byDate = new Map();
  for (const row of events || []) {
    const date = String(row.donation_date || "").slice(0, 10);
    const amount = Number(row.donation_amount) || 0;
    if (!date || amount <= 0) continue;
    const prior = byDate.get(date);
    // The same gift is copied onto every matched vote. Keep one amount per date
    // unless a later row records a different gift, then add those gifts.
    if (prior == null) byDate.set(date, amount);
    else if (prior !== amount) byDate.set(date, prior + amount);
  }
  const contributions = [...byDate.entries()].map(([date, amount]) => ({ date, amount }));
  if (!contributions.length && donor?.latest_date) {
    contributions.push({ date: donor.latest_date, amount: donor.total_amount });
  }
  contributions.sort((a, b) => String(a.date).localeCompare(String(b.date)));

  return res.status(200).json({
    total: donor?.total_amount ?? null,
    share: totalAll > 0 && donor?.total_amount != null ? donor.total_amount / totalAll : null,
    contributions,
    attribution: attribution || null,
  });
}
