import supabase from "../../../lib/supabase";
import displayNames from "../../../lib/donorDisplayNames";

const { loadDisplayNameMap, formatDonorName } = displayNames;
import donorBillMatch from "../../../lib/donorBillMatch";
import voteTitle from "../../../lib/voteTitle";
import billTitleView from "../../../lib/billTitleView";

const { donorMatchesBill } = donorBillMatch;
const { splitVoteTitle, billCitation } = voteTitle;
const { disambiguateShortTitles } = billTitleView;

async function loadPacRecipients(pacId) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("pac_donors")
      .select("politician_id, total_amount, latest_date, pac_name, recipient_fec_candidate_id, politicians(name, slug, state, party, bioguide_id, chamber, fec_candidate_id, fec_candidate_ids)")
      .eq("pac_id", pacId)
      .order("politician_id", { ascending: true })
      .order("cycle", { ascending: true, nullsFirst: true })
      .order("recipient_fec_candidate_id", { ascending: true, nullsFirst: true })
      .range(from, from + 999);
    if (error) return { data: [], error };
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return { data: rows, error: null };
}

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const pacId = String(req.query.id || "").toUpperCase();
  if (!/^C\d{8}$/.test(pacId)) return res.status(400).json({ error: "committee id is required" });

  const [{ data: attribution }, { data: donors }, { data: gifts }, { data: cards }] = await Promise.all([
    supabase.from("pac_attributions").select("committee_id, committee_name, connected_organization, industry, cause_label, donation_kind, logo_url").eq("committee_id", pacId).maybeSingle(),
    loadPacRecipients(pacId),
    supabase.from("throughline_events").select("politician_id, donation_date, donation_amount").eq("donor_name", pacId).not("donation_date", "is", null).limit(1000),
    supabase.from("matched_feed_cards").select("payload").eq("payload->>donor_pac_id", pacId).limit(200),
  ]);

  const seenGifts = new Set();
  const months = new Map();
  for (const row of gifts || []) {
    const key = `${row.politician_id}|${row.donation_date}|${row.donation_amount}`;
    if (seenGifts.has(key)) continue;
    seenGifts.add(key);
    const month = String(row.donation_date).slice(0, 7);
    months.set(month, (months.get(month) || 0) + (Number(row.donation_amount) || 0));
  }

  const { donorVerifiedForMember } = require("../../../lib/donorAttribution");
  const byMember = new Map();
  for (const row of donors || []) {
    if (!donorVerifiedForMember(row, row.politicians)) continue;
    const prior = byMember.get(row.politician_id);
    const amount = Number(row.total_amount) || 0;
    if (!prior) {
      byMember.set(row.politician_id, { ...row, total_amount: amount });
      continue;
    }
    prior.total_amount += amount;
    if (row.latest_date && (!prior.latest_date || row.latest_date > prior.latest_date)) prior.latest_date = row.latest_date;
  }
  const recipients = [...byMember.values()]
    .sort((a, b) => b.total_amount - a.total_amount)
    .slice(0, 40)
    .map((row) => ({
      politicianId: row.politician_id,
      name: row.politicians?.name || "Member of Congress",
      slug: row.politicians?.slug || null,
      state: row.politicians?.state || null,
      amount: row.total_amount,
      latestDate: row.latest_date,
    }));

  const seenVotes = new Set();
  const votes = [];
  for (const row of cards || []) {
    const payload = row.payload || {};
    const bill = {
      bill_title: payload.bill_title || payload.bill_name,
      bill_id: payload.bill_id,
      policy_area: payload.policy_area,
      subjects: payload.subjects,
    };
    if (!donorMatchesBill({
      industry: attribution?.industry || payload.industry,
      name: attribution?.committee_name || payload.donor_name,
      pacId,
      connected_organization: attribution?.connected_organization,
    }, bill)) continue;
    const title = payload.short_title || splitVoteTitle({ billTitle: bill.bill_title, billId: payload.bill_id }).shortTitle;
    const key = `${payload.politician_id || payload.politician_name}|${payload.bill_id || title}`;
    if (seenVotes.has(key)) continue;
    seenVotes.add(key);
    votes.push({
      politicianName: payload.politician_name,
      billTitle: title,
      shortTitle: title,
      billId: payload.bill_id || null,
      billNumber: billCitation(payload.bill_id),
      voteDate: payload.vote_date,
      howVoted: payload.how_voted,
      voteUrl: payload.source_url || null,
      receiptHref: payload.id ? `/receipt/${payload.id}` : null,
    });
  }
  const labeled = disambiguateShortTitles(votes).map((row) => ({ ...row, billTitle: row.displayTitle }));
  labeled.sort((a, b) => String(b.voteDate || "").localeCompare(String(a.voteDate || "")));

  const displayMap = await loadDisplayNameMap(supabase);
  const name = formatDonorName(attribution?.committee_name || donors?.[0]?.pac_name || pacId, displayMap);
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
    votes: labeled,
  });
}
