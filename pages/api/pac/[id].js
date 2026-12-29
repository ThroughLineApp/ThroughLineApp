import supabase from "../../../lib/supabase";

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const pacId = String(req.query.id || "").toUpperCase();
  if (!/^C\d{8}$/.test(pacId)) return res.status(400).json({ error: "committee id is required" });

  const [{ data: attribution }, { data: donors }, { data: gifts }, { data: cards }] = await Promise.all([
    supabase.from("pac_attributions").select("committee_id, committee_name, connected_organization, industry, cause_label, donation_kind, logo_url").eq("committee_id", pacId).maybeSingle(),
    supabase.from("pac_donors").select("politician_id, total_amount, latest_date, pac_name, politicians(name, slug, state, party)").eq("pac_id", pacId).order("total_amount", { ascending: false }).limit(40),
    supabase.from("throughline_events").select("donation_date, donation_amount").eq("donor_name", pacId).not("donation_date", "is", null).limit(500),
    supabase.from("matched_feed_cards").select("payload").eq("payload->>donor_pac_id", pacId).limit(20),
  ]);

  const months = new Map();
  for (const row of gifts || []) {
    const month = String(row.donation_date).slice(0, 7);
    months.set(month, (months.get(month) || 0) + (Number(row.donation_amount) || 0));
  }

  const recipients = (donors || []).map((row) => ({
    politicianId: row.politician_id,
    name: row.politicians?.name || "Member of Congress",
    slug: row.politicians?.slug || null,
    state: row.politicians?.state || null,
    amount: row.total_amount,
    latestDate: row.latest_date,
  }));

  const votes = (cards || []).map((row) => {
    const payload = row.payload || {};
    return {
      politicianName: payload.politician_name,
      billTitle: payload.bill_title || payload.bill_name,
      voteDate: payload.vote_date,
      howVoted: payload.how_voted,
      voteUrl: payload.source_url || null,
      receiptHref: payload.id ? `/receipt/${payload.id}` : null,
    };
  });

  const name = attribution?.committee_name || donors?.[0]?.pac_name || pacId;
  return res.status(200).json({
    pacId,
    name,
    connectedOrganization: attribution?.connected_organization || null,
    industry: attribution?.industry || attribution?.cause_label || null,
    donationKind: attribution?.donation_kind || "pac",
    logoUrl: attribution?.logo_url || null,
    fecUrl: `https://www.fec.gov/data/committee/${pacId}/`,
    total: recipients.reduce((sum, row) => sum + (Number(row.amount) || 0), 0),
    recipients,
    months: [...months.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([month, amount]) => ({ month, amount })),
    votes,
  });
}
