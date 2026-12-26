import { formatAmountFull } from "../lib/feedUtils";

const C = {
  card: "#11131a",
  border: "rgba(201,168,76,0.18)",
  gold: "#c9a84c",
  parchment: "#e8dfc8",
  dim: "#a89d88",
};

function formatDate(value) {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function ReceiptLink({ href, children }) {
  if (!href) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(event) => event.stopPropagation()}
      style={{ color: C.gold, fontFamily: "var(--tl-sans)", fontSize: 13, textDecoration: "underline" }}
    >
      {children}
    </a>
  );
}

export default function ThroughlineStoryCard({ story, onFollowDonor, followingDonor }) {
  if (!story) return null;
  const contrast = story.kind === "contrast";

  return (
    <article
      style={{
        background: C.card,
        border: `1px solid ${C.border}`,
        borderRadius: 10,
        padding: 16,
        display: "flex",
        flexDirection: "column",
        gap: 12,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 18, color: C.parchment }}>
            {story.politicianName}
          </div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 4 }}>
            {[story.party ? `Party ${story.party}` : null, story.state, story.chamber].filter(Boolean).join(" · ")}
          </div>
        </div>
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.gold, letterSpacing: "0.08em" }}>
          {contrast ? "CONTRAST" : "THROUGHLINE"}
        </div>
      </div>

      <div>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 15, color: C.parchment, lineHeight: 1.4 }}>
          {story.billName}
        </div>
        {story.howVoted && (
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.dim, marginTop: 6 }}>
            Voted {story.howVoted} on {formatDate(story.voteDate)}
          </div>
        )}
      </div>

      {contrast && story.pacTotal != null && (
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchment, lineHeight: 1.5 }}>
          {story.contrastText || `FEC records show ${story.pacCount} committees totaling ${formatAmountFull(story.pacTotal)}.`}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {(story.donors || []).map((donor) => (
          <div key={`${donor.pacId || donor.name}-${donor.date}`} style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchment, lineHeight: 1.4 }}>{donor.name}</div>
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 2 }}>
                {formatAmountFull(donor.amount)} · {formatDate(donor.date)}
                {donor.note ? ` · ${donor.note}` : ""}
              </div>
              <ReceiptLink href={donor.fecUrl}>{donor.linkLabel || "FEC committee record"}</ReceiptLink>
            </div>
            {onFollowDonor && donor.pacId && (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onFollowDonor(donor.pacId);
                }}
                style={{
                  flexShrink: 0,
                  background: "transparent",
                  border: `1px solid ${C.gold}`,
                  color: C.gold,
                  borderRadius: 16,
                  padding: "6px 10px",
                  fontFamily: "var(--tl-sans)",
                  fontSize: 11,
                  cursor: "pointer",
                }}
              >
                {followingDonor?.(donor.pacId) ? "Following" : "Follow PAC"}
              </button>
            )}
          </div>
        ))}
      </div>

      {story.statement?.quote && (
        <blockquote style={{ margin: 0, padding: "10px 12px", borderLeft: `3px solid ${C.gold}`, background: "rgba(201,168,76,0.06)" }}>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchment, lineHeight: 1.5 }}>{story.statement.quote}</div>
          <div style={{ marginTop: 6 }}>
            <ReceiptLink href={story.statement.sourceUrl}>Member statement</ReceiptLink>
          </div>
        </blockquote>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
        <ReceiptLink href={story.voteUrl}>{story.howVoted ? "Roll-call receipt" : "FEC receipt"}</ReceiptLink>
        <ReceiptLink href={story.billUrl}>Bill receipt</ReceiptLink>
      </div>
    </article>
  );
}
