import { formatAmountFull } from "../lib/feedUtils";

const C = {
  card: "#12141c",
  gold: "#c9a84c",
  parchment: "#f3ead4",
  dim: "#cbbfa6",
};

function formatDate(value) {
  if (!value) return "None yet";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export function feedDashboardStats(stories) {
  const rows = (stories || []).filter(Boolean);
  const members = new Set();
  const committees = new Set();
  let dollars = 0;
  let latest = null;
  for (const story of rows) {
    if (story.politicianName) members.add(story.politicianName);
    const donor = story.donors?.[0] || {};
    if (donor.pacId || donor.name) committees.add(donor.pacId || donor.name);
    dollars += Number(donor.amount) || 0;
    if (story.voteDate && (!latest || String(story.voteDate) > String(latest))) latest = story.voteDate;
  }
  return {
    receipts: rows.length,
    members: members.size,
    committees: committees.size,
    dollars,
    latestVote: latest,
  };
}

export default function FeedDashboard({ stories }) {
  const stats = feedDashboardStats(stories);
  if (!stats.receipts) return null;
  const cells = [
    ["Receipts", String(stats.receipts)],
    ["Members", String(stats.members)],
    ["Committees", String(stats.committees)],
    ["Dollars on this page", formatAmountFull(stats.dollars)],
    ["Latest vote", formatDate(stats.latestVote)],
  ];
  return (
    <section aria-label="Feed dashboard" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginBottom: 14 }}>
      {cells.map(([label, value]) => (
        <div key={label} style={{ background: C.card, border: "1px solid rgba(201,168,76,0.22)", borderRadius: 12, padding: "10px 12px" }}>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.dim }}>{label}</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 16, color: C.parchment, marginTop: 4 }}>{value}</div>
        </div>
      ))}
    </section>
  );
}
