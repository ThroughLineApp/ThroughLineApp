// Opt-in civic insights and the Support Throughline link.
// Pure helpers so the default, the copy, and the Stripe URL check can be
// tested without a browser or a database.
//
// NEXT_PUBLIC_STRIPE_SUPPORT_URL must be an https Stripe Payment Link
// (buy.stripe.com or donate.stripe.com). Nothing is hardcoded.

const DEFAULT_SHARE_ANONYMIZED_INSIGHTS = false;

const INSIGHTS_LABEL = "Share anonymized civic insights";

const INSIGHTS_BODY =
  "This is off by default. Turn it on only if you want Throughline to share strictly anonymized, aggregated civic trends, such as issue alignment and topic trends by state or district, with researchers, newsrooms, and advocacy groups. That sharing helps fund Throughline.";

const INSIGHTS_NEVER =
  "We never share your name, email, individual profile, or anything that identifies you. This is never sold to ad-tech brokers. You can turn it off anytime.";

const SUPPORT_LABEL = "Support Throughline";

const SUPPORT_NOTE =
  "Keeping this off is completely fine. You can support Throughline directly instead.";

const SUPPORT_DETAIL = "Optional. You choose the amount on Stripe.";

const SUPPORT_UNAVAILABLE = "Support links are coming soon.";

const COLUMN_MISSING =
  "This choice stays off for now. Nothing of yours is shared until this can be saved.";

const SAVE_ERROR = "That change did not save. Your choice is unchanged.";

const STATUS_OFF = "Off";
const STATUS_ON = "On";

const STRIPE_PAYMENT_LINK_HOSTS = new Set(["buy.stripe.com", "donate.stripe.com"]);

function readShareAnonymizedInsights(profile) {
  if (profile && profile.share_anonymized_insights === true) return true;
  return DEFAULT_SHARE_ANONYMIZED_INSIGHTS;
}

function insightsPreferencePayload(enabled, now = new Date()) {
  const at = now instanceof Date ? now : new Date(now);
  return {
    share_anonymized_insights: enabled === true,
    share_anonymized_insights_updated_at: at.toISOString(),
  };
}

function errorText(error) {
  if (!error) return "";
  return [error.message, error.details, error.hint, error.code]
    .filter((part) => part != null && part !== "")
    .join(" ");
}

function isInsightsColumnMissing(error) {
  const text = errorText(error);
  if (!/share_anonymized_insights/i.test(text)) return false;
  const code = String(error.code || "");
  if (code === "42703" || code === "PGRST204") return true;
  return /(schema cache|does not exist|could not find|column)/i.test(text);
}

function stripWrappingQuotes(value) {
  if (
    (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
    (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
  ) {
    return value.slice(1, -1).trim();
  }
  return value;
}

function resolveStripeSupportUrl(raw) {
  if (raw == null) return null;
  const value = stripWrappingQuotes(String(raw).trim());
  if (!value) return null;
  if (/[\u0000-\u001F\u007F]/.test(value)) return null;
  if (!/^https:\/\//i.test(value)) return null;

  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  if (parsed.port && parsed.port !== "443") return null;

  const host = parsed.hostname.toLowerCase();
  if (!STRIPE_PAYMENT_LINK_HOSTS.has(host)) return null;

  const path = parsed.pathname.replace(/\/+$/, "");
  if (!path || path === "/") return null;
  if (path.includes("\\")) return null;

  const href = parsed.href;
  if (!href.startsWith("https://")) return null;
  if (/[\u0000-\u001F\u007F]/.test(href)) return null;
  return href;
}

function stripeSupportHref(raw) {
  const value = arguments.length > 0 ? raw : process.env.NEXT_PUBLIC_STRIPE_SUPPORT_URL;
  return resolveStripeSupportUrl(value);
}

const USER_FACING_COPY = [
  INSIGHTS_LABEL,
  INSIGHTS_BODY,
  INSIGHTS_NEVER,
  SUPPORT_LABEL,
  SUPPORT_NOTE,
  SUPPORT_DETAIL,
  SUPPORT_UNAVAILABLE,
  COLUMN_MISSING,
  SAVE_ERROR,
  STATUS_OFF,
  STATUS_ON,
];

module.exports = {
  DEFAULT_SHARE_ANONYMIZED_INSIGHTS,
  INSIGHTS_LABEL,
  INSIGHTS_BODY,
  INSIGHTS_NEVER,
  SUPPORT_LABEL,
  SUPPORT_NOTE,
  SUPPORT_DETAIL,
  SUPPORT_UNAVAILABLE,
  COLUMN_MISSING,
  SAVE_ERROR,
  STATUS_OFF,
  STATUS_ON,
  USER_FACING_COPY,
  readShareAnonymizedInsights,
  insightsPreferencePayload,
  isInsightsColumnMissing,
  resolveStripeSupportUrl,
  stripeSupportHref,
};
