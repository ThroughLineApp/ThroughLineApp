import {
  GROUNDLINE_CAPTION,
  GROUNDLINE_CTA_LABEL,
  groundlineHref,
} from "../lib/groundline";

export default function GroundlineCta({ compact = false, style = null }) {
  return (
    <a
      href={groundlineHref()}
      data-groundline-cta="true"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: compact ? 3 : 4,
        width: "100%",
        boxSizing: "border-box",
        padding: compact ? "12px 14px" : "14px 16px",
        border: "1px solid rgba(201,168,76,0.42)",
        borderRadius: 8,
        background: "#11131a",
        textDecoration: "none",
        ...style,
      }}
    >
      <span
        style={{
          fontFamily: "var(--tl-sans)",
          fontWeight: 700,
          fontSize: compact ? 14 : 15,
          lineHeight: 1.35,
          color: "#e8dfc8",
        }}
      >
        {GROUNDLINE_CTA_LABEL}
      </span>
      <span
        style={{
          fontFamily: "var(--tl-sans)",
          fontWeight: 600,
          fontSize: 11,
          letterSpacing: "0.16em",
          textTransform: "uppercase",
          color: "#c9a84c",
        }}
      >
        {GROUNDLINE_CAPTION}
      </span>
    </a>
  );
}
