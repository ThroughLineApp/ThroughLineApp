// Single config place for the Groundline companion tool.
// Set NEXT_PUBLIC_GROUNDLINE_URL to point at a future custom domain.

export const DEFAULT_GROUNDLINE_URL = "https://groundline-civic.netlify.app";

export const GROUNDLINE_CTA_LABEL = "Check your local ballot & call your reps";
export const GROUNDLINE_CAPTION = "Groundline";

export function groundlineHref() {
  const raw = String(process.env.NEXT_PUBLIC_GROUNDLINE_URL || DEFAULT_GROUNDLINE_URL).trim();
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return DEFAULT_GROUNDLINE_URL;
    }
    return url.toString().replace(/\/$/, "");
  } catch (_) {
    return DEFAULT_GROUNDLINE_URL;
  }
}
