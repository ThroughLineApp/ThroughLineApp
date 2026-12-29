import Head from "next/head";
import { useRouter } from "next/router";

const { SITE_URL } = require("../lib/siteUrl");

export { SITE_URL };
export const OG_IMAGE = `${SITE_URL}/og-image.png`;

export const DEFAULT_TITLE = "Throughline — Every vote has a price. We show you the receipt.";
export const DEFAULT_DESCRIPTION = "Follow the money behind every congressional vote. See which politicians vote for their donors.";

export const ROUTE_SEO = {
  "/": {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  },
  "/feed": {
    title: "Throughline — Every vote has a price. We show you the receipt.",
    description: "Follow the money behind every congressional vote. See which politicians vote for their donors.",
  },
  "/explore": {
    title: "Explore Politicians — Throughline",
    description: "Explore every member of Congress. See their donor alignment score, match percentage, and funding sources.",
  },
  "/commentators/submit": {
    title: "Submit a Commentator — Throughline",
    description: "Submit a commentator or show for a sourced funding and ownership review.",
  },
  "/quiz": {
    title: "Your Political Thumbprint · Throughline",
    description: "Take the Throughline quiz and see how your views line up with the money behind congressional votes.",
  },
  "/profile": {
    title: "My Profile · Throughline",
    description: "Your political thumbprint and followed politicians on Throughline.",
  },
  "/support": {
    title: "Support Throughline",
    description: "What support pays for, and why Throughline does not use ads, sell data, or put records behind a paywall.",
  },
  "/reset-password": {
    title: "Reset Password — Throughline",
    description: "Set a new password for your Throughline account.",
  },
};

export function seoForPath(pathname) {
  return ROUTE_SEO[pathname] || {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
  };
}

export function canonicalUrl(asPath) {
  const path = String(asPath || "/").split("?")[0].split("#")[0] || "/";
  if (path === "/") return SITE_URL;
  return `${SITE_URL}${path.startsWith("/") ? path : `/${path}`}`;
}

export default function SeoHead({
  title,
  description,
  url,
  titleTag = true,
  descriptionTag = true,
  social = true,
}) {
  const router = useRouter();
  const route = seoForPath(router.pathname);
  const pageTitle = title || route.title;
  const pageDescription = description || route.description;
  const pageUrl = url || canonicalUrl(router.asPath);

  return (
    <Head>
      {titleTag ? <title>{pageTitle}</title> : null}
      {descriptionTag ? <meta name="description" content={pageDescription} /> : null}
      {social ? <meta key="og:title" property="og:title" content={pageTitle} /> : null}
      {social ? <meta key="og:description" property="og:description" content={pageDescription} /> : null}
      {social ? <meta key="og:image" property="og:image" content={OG_IMAGE} /> : null}
      {social ? <meta key="og:url" property="og:url" content={pageUrl} /> : null}
      {social ? <meta key="og:type" property="og:type" content="website" /> : null}
      {social ? <meta key="og:site_name" property="og:site_name" content="Throughline" /> : null}
      {social ? <meta key="twitter:card" name="twitter:card" content="summary_large_image" /> : null}
      {social ? <meta key="twitter:title" name="twitter:title" content={pageTitle} /> : null}
      {social ? <meta key="twitter:description" name="twitter:description" content={pageDescription} /> : null}
      {social ? <meta key="twitter:image" name="twitter:image" content={OG_IMAGE} /> : null}
    </Head>
  );
}
