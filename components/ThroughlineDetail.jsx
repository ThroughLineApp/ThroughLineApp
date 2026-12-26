import { ThroughlineTimeline, DonationLegend } from "./ThroughlineStoryCard";
import { formatAmountFull } from "../lib/feedUtils";

const C = {
  gold: "#c9a84c",
  teal: "#06b6d4",
  parchment: "#e8dfc8",
  dim: "#a89d88",
  card: "#12141c",
};

function formatDate(value) {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function Receipt({ href, children }) {
  if (!href) return null;
  return <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: C.gold, fontSize: 13 }}>{children}</a>;
}

export default function ThroughlineDetail({ story, profile }) {
  if (!story) return null;
  const donor = story.donors?.[0] || {};
  const bars = profile?.contributions || [];
  const max = Math.max(1, ...bars.map((row) => Number(row.amount) || 0));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section style={{ background: C.card, borderRadius: 16, padding: 16, border: "1px solid rgba(201,168,76,0.2)" }}>
        <div style={{ color: C.parchment, fontWeight: 800, fontSize: 22, marginBottom: 12 }}>{story.politicianName}</div>
        <ThroughlineTimeline story={story} />
        <div style={{ marginTop: 12 }}><DonationLegend /></div>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
        <div style={{ background: C.card, borderRadius: 16, padding: 16 }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: "0.12em" }}>DONOR</div>
          <h2 style={{ color: C.parchment, fontSize: 20, margin: "8px 0" }}>{donor.name}</h2>
          <div style={{ color: C.dim, fontSize: 13 }}>{[donor.connectedOrganization, donor.causeLabel].filter(Boolean).join(" · ")}</div>
          <p style={{ color: C.parchment, fontSize: 14, lineHeight: 1.5 }}>{donor.whoTheyAre || "No committee profile is on file yet."}</p>
          <div style={{ color: C.parchment, fontSize: 14 }}>Committee total on file for this member: {formatAmountFull(profile?.total ?? donor.amount)}</div>
          <div style={{ color: C.dim, fontSize: 12, marginTop: 4 }}>Dated receipts on file</div>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 6, height: 72, marginTop: 12 }}>
            {(bars.length ? bars : [{ date: donor.date, amount: donor.amount }]).map((row) => (
              <div key={`${row.date}-${row.amount}`} title={`${formatDate(row.date)} ${formatAmountFull(row.amount)}`} style={{ flex: 1, background: C.teal, height: `${Math.max(8, (Number(row.amount) / max) * 72)}px`, borderRadius: 4 }} />
            ))}
          </div>
        </div>
        <div style={{ background: C.card, borderRadius: 16, padding: 16 }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: "0.12em" }}>BILL</div>
          <h2 style={{ color: C.parchment, fontSize: 20, margin: "8px 0" }}>{story.billName}</h2>
          <div style={{ color: C.dim, fontSize: 13 }}>{formatDate(story.voteDate)} · {story.howVoted || "Vote not recorded"}</div>
          <p style={{ color: C.parchment, fontSize: 14, lineHeight: 1.5 }}>{story.billSummary || "This is the recorded vote named above. Open the bill link for the full text."}</p>
          <Receipt href={story.billUrl}>Full bill</Receipt>
        </div>
      </section>

      <section style={{ background: C.card, borderRadius: 16, padding: 16 }}>
        <p style={{ color: C.parchment, fontSize: 14, lineHeight: 1.55, margin: 0 }}>
          {story.politicianName} is listed with {formatAmountFull(donor.amount)} from {donor.name} dated {formatDate(donor.date)}, and a {story.howVoted || "recorded"} vote on {formatDate(story.voteDate)}. This shows a match between votes and donors&apos; interests, not proof donations caused the votes.
        </p>
      </section>

      {story.statement?.quote ? (
        <section style={{ background: C.card, borderRadius: 16, padding: 16, borderLeft: `3px solid ${C.gold}` }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: "0.12em" }}>MEMBER RESPONSE</div>
          <p style={{ color: C.parchment, fontSize: 14, lineHeight: 1.5 }}>{story.statement.quote}</p>
          <Receipt href={story.statement.sourceUrl}>Statement source</Receipt>
        </section>
      ) : null}

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Receipt href={donor.fecUrl}>FEC record</Receipt>
        <Receipt href={story.voteUrl}>Roll call</Receipt>
        <Receipt href={story.billUrl}>Congress.gov</Receipt>
      </div>
    </div>
  );
}
