import { levelStyle, mediaStyle } from "../../lib/mediaCatalog";

export function MediaBadge({ category, solid = false }) {
  const style = mediaStyle(category);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "4px 10px",
        borderRadius: 999,
        fontSize: 12,
        lineHeight: 1.3,
        fontWeight: 700,
        letterSpacing: 0.2,
        whiteSpace: "nowrap",
        color: solid ? "#ffffff" : style.color,
        background: solid ? style.color : style.bg,
        border: `1px solid ${solid ? style.color : style.border}`,
      }}
    >
      {category}
    </span>
  );
}

export function AxisBadge({ axis, label, level }) {
  const style = levelStyle(level);
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 10px",
        borderRadius: 999,
        fontSize: 12,
        lineHeight: 1.3,
        fontWeight: 700,
        color: style.color,
        background: style.bg,
        border: `1px solid ${style.border}`,
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: 999, background: style.color, display: "inline-block", flexShrink: 0 }} />
      {axis ? <span style={{ fontWeight: 500, opacity: 0.85 }}>{axis}:</span> : null}
      <span>{label}</span>
    </span>
  );
}

export function UnassessedBadge() {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        padding: "4px 10px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 700,
        color: "#a89d88",
        background: "rgba(168, 157, 136, 0.12)",
        border: "1px solid rgba(168, 157, 136, 0.35)",
      }}
    >
      Not yet assessed
    </span>
  );
}

export function FundingIndicators({ assessment }) {
  if (!assessment) return <UnassessedBadge />;
  return (
    <>
      <AxisBadge axis="Transparency" label={assessment.transparency_label} level={assessment.transparency_level} />
      <AxisBadge axis="Influence" label={assessment.influence_label} level={assessment.influence_level} />
    </>
  );
}
