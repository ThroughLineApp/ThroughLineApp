const C = {
  card: "#12141c",
  gold: "#c9a84c",
  parchment: "#f3ead4",
  dim: "#cbbfa6",
};

function formatDate(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default function MixedFeedCard({ entry }) {
  const item = entry?.item;
  if (!item) return null;
  const label = entry.kind === "vote" ? "VOTE" : entry.kind === "news" ? "NEWS" : "VIDEO";
  return (
    <article style={{ background: C.card, border: "1px solid rgba(201,168,76,0.22)", borderRadius: 16, padding: 16 }}>
      <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.14em", color: C.gold }}>{label}</div>
      {entry.kind === "video" && item.photoUrl ? (
        <img src={item.photoUrl} alt="" style={{ width: "100%", maxHeight: 180, objectFit: "contain", background: "#0b0d12", borderRadius: 10, marginTop: 10 }} />
      ) : null}
      <h2 style={{ fontFamily: "var(--tl-sans)", fontSize: 18, color: C.parchment, margin: "8px 0" }}>{item.title}</h2>
      {item.politicianName && entry.kind === "vote" ? (
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.dim }}>{item.politicianName} voted {item.howVoted}{item.voteDate ? ` · ${formatDate(item.voteDate)}` : ""}</div>
      ) : null}
      {item.quote ? (
        <p style={{ fontFamily: "var(--tl-sans)", fontSize: 14, lineHeight: 1.5, color: C.parchment }}>{item.quote}</p>
      ) : null}
      {item.outlet ? (
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.dim }}>{item.outlet}</div>
      ) : null}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 10 }}>
        {item.href ? <a href={item.href} style={{ color: C.gold, fontSize: 13, fontWeight: 700 }}>Open show</a> : null}
        {item.sourceUrl ? <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" style={{ color: C.gold, fontSize: 13 }}>Source</a> : null}
      </div>
    </article>
  );
}
