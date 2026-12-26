// pages/sitemap.xml.js
// Dynamic sitemap — pulls politician and media slugs from Supabase so Google
// indexes every profile page automatically as the database grows.
//
// Next.js serves this as /sitemap.xml via getServerSideProps.

import { createClient } from "@supabase/supabase-js";
const { SITE_URL } = require("../lib/siteUrl");

const STATIC_PAGES = [
  { path: "",          priority: "1.0", changefreq: "daily"   },
  { path: "/explore",  priority: "0.9", changefreq: "daily"   },
  { path: "/quiz",     priority: "0.8", changefreq: "monthly" },
  { path: "/events",   priority: "0.6", changefreq: "weekly"  },
  { path: "/call",     priority: "0.6", changefreq: "monthly" },
];

function urlEntry(path, changefreq, priority) {
  return `
  <url>
    <loc>${SITE_URL}${path}</loc>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

function buildSitemap({ staticPages, politicians, people, shows }) {
  const staticEntries = staticPages.map(({ path, priority, changefreq }) =>
    urlEntry(path, changefreq, priority)
  );
  const politicianEntries = politicians.map(({ slug }) =>
    urlEntry(`/politician/${slug}`, "weekly", "0.8")
  );
  const peopleEntries = people.map(({ slug }) =>
    urlEntry(`/media/person/${slug}`, "weekly", "0.7")
  );
  const showEntries = shows.map(({ slug }) =>
    urlEntry(`/media/show/${slug}`, "weekly", "0.7")
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...staticEntries, ...politicianEntries, ...peopleEntries, ...showEntries].join("")}
</urlset>`;
}

export default function Sitemap() {
  return null;
}

export async function getServerSideProps({ res }) {
  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );

  const [politiciansRes, peopleRes, showsRes] = await Promise.all([
    supabase
      .from("politicians")
      .select("slug")
      .eq("is_current", true)
      .not("slug", "is", null),
    supabase
      .from("commentators")
      .select("slug")
      .eq("published", true)
      .eq("editorial_status", "approved")
      .not("slug", "is", null),
    supabase
      .from("commentator_shows")
      .select("slug")
      .eq("published", true)
      .eq("editorial_status", "approved")
      .not("slug", "is", null),
  ]);

  if (politiciansRes.error) console.error("Sitemap: politicians error", politiciansRes.error);
  if (peopleRes.error) console.error("Sitemap: commentators error", peopleRes.error);
  if (showsRes.error) console.error("Sitemap: shows error", showsRes.error);

  const sitemap = buildSitemap({
    staticPages: STATIC_PAGES,
    politicians: politiciansRes.data ?? [],
    people: peopleRes.data ?? [],
    shows: showsRes.data ?? [],
  });

  res.setHeader("Content-Type", "application/xml");
  res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate");
  res.write(sitemap);
  res.end();

  return { props: {} };
}
