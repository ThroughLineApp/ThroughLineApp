import settings from "../lib/monetizationSettings";

const SR_ONLY = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0, 0, 0, 0)",
  whiteSpace: "nowrap",
  border: 0,
};

const buttonStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  position: "relative",
  fontFamily: "var(--tl-sans)",
  fontWeight: 600,
  fontSize: 14,
  lineHeight: 1.2,
  color: "#c9a84c",
  background: "transparent",
  border: "1px solid rgba(201,168,76,0.35)",
  borderRadius: 4,
  padding: "10px 16px",
  textDecoration: "none",
  width: "fit-content",
  cursor: "pointer",
};

const footerLinkStyle = {
  position: "relative",
  fontFamily: "var(--tl-sans)",
  fontWeight: 600,
  fontSize: 13,
  lineHeight: 1.4,
  color: "#c9a84c",
  textDecoration: "underline",
  textUnderlineOffset: 3,
};

function quietStyle(variant) {
  return {
    fontFamily: "var(--tl-sans)",
    fontWeight: 400,
    fontSize: variant === "footer" ? 13 : 14,
    lineHeight: 1.5,
    color: "#a89d88",
    margin: 0,
  };
}

export default function SupportThroughline({ variant = "button" }) {
  const href = settings.stripeSupportHref();

  if (!href) {
    return (
      <p data-support-state="unconfigured" style={quietStyle(variant)}>
        {settings.SUPPORT_UNAVAILABLE}
      </p>
    );
  }

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-support-state="ready"
      style={variant === "footer" ? footerLinkStyle : buttonStyle}
    >
      {settings.SUPPORT_LABEL}
      <span style={SR_ONLY}> (opens in a new tab)</span>
    </a>
  );
}
