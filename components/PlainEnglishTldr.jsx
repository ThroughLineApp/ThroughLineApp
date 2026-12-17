import { buildPlainEnglishTldr } from "../lib/plainEnglishTldr";

const SANS = "var(--tl-sans), Inter, ui-sans-serif, system-ui, sans-serif";
const MONO = 'var(--tl-mono), "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export default function PlainEnglishTldr({ record, variant = "strip" }) {
  const tldr = buildPlainEnglishTldr(record);
  const label = {
    fontFamily: MONO,
    fontSize: 10,
    fontWeight: 600,
    letterSpacing: "0.14em",
    textTransform: "uppercase",
    color: "#C9A84C",
  };

  if (variant === "detail") {
    return (
      <section
        data-testid="plain-tldr"
        style={{
          background: "#111318",
          borderRadius: 12,
          border: "0.5px solid rgba(255,255,255,0.08)",
          borderLeft: "4px solid #C9A84C",
          padding: "20px 20px 18px 22px",
          marginBottom: 16,
        }}
      >
        <div style={{ ...label, marginBottom: 14 }}>
          TL;DR — Plain English & The Throughline
        </div>
        <div style={{ ...label, letterSpacing: "0.08em", color: "#C8C0B4", marginBottom: 6 }}>
          What this vote actually does
        </div>
        <p style={{
          fontFamily: SANS,
          fontSize: 16,
          lineHeight: 1.6,
          color: "#F0ECE4",
          margin: "0 0 14px",
        }}>
          {tldr.whatItDoes}
        </p>
        <div style={{ ...label, letterSpacing: "0.08em", color: "#C8C0B4", marginBottom: 6 }}>
          The Throughline
        </div>
        <p style={{
          fontFamily: SANS,
          fontSize: 16,
          lineHeight: 1.6,
          color: "#F0ECE4",
          margin: 0,
        }}>
          {tldr.throughline}
        </p>
      </section>
    );
  }

  return (
    <div
      data-testid="plain-tldr"
      style={{
        marginTop: 12,
        padding: "10px 12px",
        background: "rgba(255,255,255,0.035)",
        borderRadius: 8,
        border: "1px solid rgba(255,255,255,0.06)",
      }}
    >
      <div style={{ ...label, marginBottom: 6 }}>TL;DR</div>
      <p style={{
        fontFamily: SANS,
        fontSize: 15,
        lineHeight: 1.55,
        color: "#F0ECE4",
        margin: "0 0 6px",
      }}>
        {tldr.whatItDoes}
      </p>
      <p style={{
        fontFamily: SANS,
        fontSize: 15,
        lineHeight: 1.55,
        color: "#F0ECE4",
        margin: 0,
      }}>
        {tldr.throughline}
      </p>
    </div>
  );
}
