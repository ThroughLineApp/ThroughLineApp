import SupportThroughline from "./SupportThroughline";
import { groundlineHref } from "../lib/groundline";

export default function SiteFooter() {
  return (
    <footer
      className="tl-site-footer"
      style={{
        background: "#0a0b0d",
        borderTop: "1px solid rgba(201,168,76,0.12)",
        padding: "22px 24px calc(22px + env(safe-area-inset-bottom))",
      }}
    >
      <style>{`
        @media (max-width: 768px) {
          .tl-site-footer {
            padding-bottom: calc(84px + env(safe-area-inset-bottom)) !important;
          }
        }
      `}</style>
      <div
        style={{
          maxWidth: 640,
          margin: "0 auto",
          display: "flex",
          flexWrap: "wrap",
          gap: 10,
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <span
          style={{
            fontFamily: "var(--tl-sans)",
            fontSize: 11,
            letterSpacing: "0.18em",
            color: "#a89d88",
          }}
        >
          THROUGHLINE
        </span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 14, alignItems: "center" }}>
          <a
            href={groundlineHref()}
            style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 600,
              fontSize: 13,
              lineHeight: 1.4,
              color: "#c9a84c",
              textDecoration: "underline",
              textUnderlineOffset: 3,
            }}
          >
            Groundline
          </a>
          <SupportThroughline variant="footer" />
        </div>
      </div>
    </footer>
  );
}
