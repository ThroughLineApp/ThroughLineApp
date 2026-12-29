import settings from "../lib/monetizationSettings";

const buttonStyle = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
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
};

const footerLinkStyle = {
  fontFamily: "var(--tl-sans)",
  fontWeight: 600,
  fontSize: 13,
  lineHeight: 1.4,
  color: "#c9a84c",
  textDecoration: "underline",
  textUnderlineOffset: 3,
};

export default function SupportThroughline({ variant = "button" }) {
  return (
    <a
      href="/support"
      data-support-state="ready"
      style={variant === "footer" ? footerLinkStyle : buttonStyle}
    >
      {settings.SUPPORT_LABEL}
    </a>
  );
}
