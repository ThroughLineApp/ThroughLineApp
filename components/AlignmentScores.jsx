import alignmentLib from "../lib/alignmentScores";

const { alignmentView, HOW_CALCULATED } = alignmentLib;

const GOOD = "#3ecf8e";
const BAD = "#f07167";
const MUTED = "#8d8474";
const TRACK = "rgba(255,255,255,0.08)";

function mix(from, to, amount) {
  const parse = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const a = parse(from);
  const b = parse(to);
  const t = Math.max(0, Math.min(1, amount));
  return `#${a.map((channel, i) => Math.round(channel + (b[i] - channel) * t).toString(16).padStart(2, "0")).join("")}`;
}

function Bar({ label, score, tone, explanation, extra }) {
  const width = score == null ? 0 : Math.max(0, Math.min(100, score));
  const color = score == null ? MUTED : mix(MUTED, tone === "warning" ? BAD : GOOD, width / 100);
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline" }}>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 14, color: "#f3ead4" }}>{label}</div>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: score == null ? 13 : 22, color: score == null ? "#cbbfa6" : color, textAlign: "right" }}>
          {score == null ? "Not yet assessed" : score}
        </div>
      </div>
      <div style={{ height: 10, background: TRACK, borderRadius: 99, marginTop: 6, overflow: "hidden" }}>
        <div style={{ width: `${width}%`, height: "100%", background: color }} />
      </div>
      {extra ? <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: "#f3ead4", marginTop: 6 }}>{extra}</div> : null}
      {explanation ? <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: "#cbbfa6", marginTop: 4, lineHeight: 1.45 }}>{explanation}</div> : null}
    </div>
  );
}

export default function AlignmentScores({ politician, compact = false }) {
  const view = alignmentView(politician || {});
  if (compact) {
    return (
      <div>
        <Bar
          label="Big-money alignment"
          score={view.bigReady ? view.bigScore : null}
          tone="warning"
          explanation={view.bigReady && (view.bigBasis === "funding_mix" || view.bigBasis === "funding_mix_limited") ? view.bigText : ""}
        />
        <Bar
          label="Small-donor & constituent alignment"
          score={view.smallReady ? view.smallScore : null}
          tone="good"
          explanation={view.smallReady ? view.smallText : ""}
        />
      </div>
    );
  }
  return (
    <div style={{ background: "#11131a", border: "1px solid rgba(201,168,76,0.12)", borderRadius: 2, padding: 16 }}>
      <Bar
        label="Big-money alignment"
        score={view.bigReady ? view.bigScore : null}
        tone="warning"
        extra={view.bigShareText}
        explanation={view.bigText}
      />
      <Bar
        label="Small-donor & constituent alignment"
        score={view.smallReady ? view.smallScore : null}
        tone="good"
        explanation={view.smallText}
      />
      <details>
        <summary style={{ cursor: "pointer", fontFamily: "var(--tl-sans)", fontSize: 13, color: "#c9a84c" }}>How this is calculated</summary>
        <p style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: "#f3ead4", lineHeight: 1.5 }}>{HOW_CALCULATED.bigMoney}</p>
        <p style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: "#f3ead4", lineHeight: 1.5 }}>{HOW_CALCULATED.smallDonor}</p>
        <p style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: "#cbbfa6", lineHeight: 1.5 }}>{HOW_CALCULATED.sources}</p>
      </details>
    </div>
  );
}
