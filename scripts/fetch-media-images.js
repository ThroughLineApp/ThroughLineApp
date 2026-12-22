// Source, download, and resize Media portraits and show images.
// People: Wikimedia Commons first, then an official outlet photo already on file.
// Shows: official logo/key art from Wikipedia/Commons when the page is clearly the show.
// Unconfident matches are left without an image.

"use strict";

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public/media");
const MANIFEST = path.join(ROOT, "data/media/images.json");
const UA = "ThroughlineNews/1.0 (https://throughlinenews.org; media image sourcing)";

const PEOPLE = JSON.parse(fs.readFileSync("/tmp/people.json", "utf8"));
const SHOWS = JSON.parse(fs.readFileSync("/tmp/shows.json", "utf8"));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function getJson(url) {
  const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return response.json();
}

async function getBuffer(url) {
  const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "image/*,*/*" }, redirect: "follow" });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  const type = response.headers.get("content-type") || "";
  if (!type.startsWith("image/") && !type.includes("svg") && !type.includes("octet-stream")) {
    throw new Error(`not an image (${type}) ${url}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

function norm(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokens(value) {
  return norm(value).split(" ").filter((part) => part.length > 2 && !["the", "and", "with", "for", "show", "news"].includes(part));
}

function nameMatches(title, name) {
  const titleNorm = norm(title);
  const nameNorm = norm(name);
  if (!titleNorm || !nameNorm) return false;
  if (titleNorm === nameNorm) return true;
  if (titleNorm.startsWith(nameNorm + " ")) return true;
  const parts = nameNorm.split(" ").filter(Boolean);
  if (parts.length >= 2 && parts.every((part) => titleNorm.includes(part))) return true;
  return false;
}

function outletHit(text, outlet, showName) {
  const hay = norm(text);
  const needles = [...tokens(outlet), ...tokens(showName)].filter((part) => part.length > 3);
  return needles.some((needle) => hay.includes(needle));
}

function commonsFileFromUrl(url) {
  try {
    const parsed = new URL(url);
    const parts = decodeURIComponent(parsed.pathname).split("/");
    const file = parts[parts.length - 1].replace(/^\d+px-/, "");
    if (!parsed.hostname.includes("wikimedia.org")) return null;
    if (!parsed.pathname.includes("/commons/")) return null;
    return file;
  } catch {
    return null;
  }
}

async function commonsMeta(fileName) {
  if (!fileName) return null;
  const title = fileName.startsWith("File:") ? fileName : `File:${fileName}`;
  const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
    action: "query",
    titles: title,
    prop: "imageinfo",
    iiprop: "url|extmetadata|mime",
    format: "json",
  });
  const data = await getJson(url);
  const page = Object.values(data.query?.pages || {})[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata || {};
  const license = meta.LicenseShortName?.value || meta.License?.value || "";
  const artist = String(meta.Artist?.value || "").replace(/<[^>]+>/g, "").trim();
  const free = /cc|public domain|pd-|gfdl|free/i.test(license) && !/fair use|non-free/i.test(license);
  return {
    filePage: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    downloadUrl: info.url,
    license: license || "See Commons file page",
    author: artist || "Wikimedia Commons contributor",
    free,
    mime: info.mime,
  };
}

async function wikiSearch(query) {
  const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: query,
    gsrlimit: "5",
    prop: "extracts|pageimages|description|info",
    exintro: "1",
    explaintext: "1",
    exchars: "400",
    piprop: "original|name",
    inprop: "url",
    format: "json",
  });
  const data = await getJson(url);
  return Object.values(data.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));
}

async function saveWebp(buffer, dest, kind) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  let image = sharp(buffer, { density: 180, failOn: "none" }).rotate();
  if (kind === "logo") {
    image = image.resize({ width: 400, height: 400, fit: "inside", withoutEnlargement: false, background: { r: 255, g: 255, b: 255, alpha: 0 } });
  } else {
    image = image.resize({ width: 400, height: 500, fit: "cover", position: "attention" });
  }
  await image.webp({ quality: 82 }).toFile(dest);
}

async function sourcePerson(person) {
  const queries = [
    `${person.name} ${person.network_or_outlet}`,
    `${person.name} ${person.show_name}`,
    person.name,
  ];
  for (const query of queries) {
    await sleep(120);
    let pages = [];
    try {
      pages = await wikiSearch(query);
    } catch (error) {
      continue;
    }
    for (const page of pages) {
      if (!nameMatches(page.title, person.name)) continue;
      const blob = `${page.title} ${page.description || ""} ${page.extract || ""}`;
      const roleOk = /journalist|anchor|host|podcast|commentator|correspondent|presenter|broadcaster|news|television|radio|youtube|media/i.test(blob);
      if (!roleOk) continue;
      if (!outletHit(blob, person.network_or_outlet, person.show_name) && !outletHit(blob, person.network_or_outlet, person.name)) {
        // Still accept a unique full-name journalist page when the outlet is a personal brand.
        if (norm(page.title) !== norm(person.name)) continue;
      }
      const original = page.original?.source;
      const file = commonsFileFromUrl(original || "");
      if (!file) continue;
      await sleep(80);
      const meta = await commonsMeta(file);
      if (!meta?.free || !meta.downloadUrl) continue;
      return {
        kind: "person",
        id: person.id,
        imageKind: "photo",
        downloadUrl: meta.downloadUrl,
        credit: `${meta.author} / Wikimedia Commons, ${meta.license}`,
        sourceUrl: meta.filePage,
        match: page.title,
      };
    }
  }

  if (person.photo_url) {
    const file = commonsFileFromUrl(person.photo_url);
    if (file) {
      const meta = await commonsMeta(file);
      if (meta?.downloadUrl) {
        return {
          kind: "person",
          id: person.id,
          imageKind: "photo",
          downloadUrl: meta.downloadUrl,
          credit: `${meta.author} / Wikimedia Commons, ${meta.license}`,
          sourceUrl: meta.filePage,
          match: "existing commons photo",
        };
      }
    }
    return {
      kind: "person",
      id: person.id,
      imageKind: "photo",
      downloadUrl: person.photo_url,
      credit: `Official photo from ${person.network_or_outlet}`,
      sourceUrl: person.photo_url,
      match: "existing official photo",
    };
  }
  return null;
}

function showTitleMatches(title, showName) {
  const a = norm(title);
  const b = norm(showName);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.includes(b) || b.includes(a)) return true;
  const showTokens = tokens(showName);
  if (showTokens.length >= 2 && showTokens.every((token) => a.includes(token))) return true;
  return false;
}

async function sourceShow(show) {
  const queries = [
    `${show.name} ${show.network_or_outlet}`,
    show.name,
  ];
  for (const query of queries) {
    await sleep(120);
    let pages = [];
    try {
      pages = await wikiSearch(query);
    } catch {
      continue;
    }
    for (const page of pages) {
      if (!showTitleMatches(page.title, show.name)) continue;
      const blob = `${page.title} ${page.description || ""} ${page.extract || ""}`;
      if (!/show|program|programme|podcast|news|series|television|radio|youtube/i.test(blob)) continue;
      if (!outletHit(blob, show.network_or_outlet, show.name) && norm(page.title) !== norm(show.name)) continue;
      const original = page.original?.source;
      if (!original) continue;
      const file = commonsFileFromUrl(original);
      let credit = `Wikipedia / Wikimedia, ${page.title}`;
      let sourceUrl = page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`;
      let downloadUrl = original;
      if (file) {
        await sleep(80);
        const meta = await commonsMeta(file);
        if (meta?.downloadUrl) {
          downloadUrl = meta.downloadUrl;
          credit = `${meta.author} / Wikimedia Commons, ${meta.license}`;
          sourceUrl = meta.filePage;
        }
      }
      const logoLike = /\.svg|logo|wordmark/i.test(original) || /\.svg/i.test(downloadUrl);
      return {
        kind: "show",
        id: show.id,
        imageKind: logoLike ? "logo" : "photo",
        downloadUrl,
        credit,
        sourceUrl,
        match: page.title,
      };
    }
  }

  if (show.photo_url) {
    const file = commonsFileFromUrl(show.photo_url);
    if (file) {
      const meta = await commonsMeta(file);
      if (meta?.downloadUrl) {
        return {
          kind: "show",
          id: show.id,
          imageKind: show.image_kind || "logo",
          downloadUrl: meta.downloadUrl,
          credit: `${meta.author} / Wikimedia Commons, ${meta.license}`,
          sourceUrl: meta.filePage,
          match: "existing commons image",
        };
      }
    }
    return {
      kind: "show",
      id: show.id,
      imageKind: show.image_kind || "photo",
      downloadUrl: show.photo_url,
      credit: `Official image from ${show.network_or_outlet}`,
      sourceUrl: show.photo_url,
      match: "existing official image",
    };
  }
  return null;
}

async function materialize(item) {
  const folder = item.kind === "person" ? "people" : "shows";
  const dest = path.join(OUT_DIR, folder, `${item.id}.webp`);
  const publicUrl = `/media/${folder}/${item.id}.webp`;
  if (fs.existsSync(dest) && fs.statSync(dest).size > 1000) {
    return { ...item, publicUrl, skippedDownload: true };
  }
  const buffer = await getBuffer(item.downloadUrl);
  await saveWebp(buffer, dest, item.imageKind);
  return { ...item, publicUrl };
}

async function main() {
  const manifest = { generatedAt: new Date().toISOString(), people: {}, shows: {}, unmatchedPeople: [], unmatchedShows: [] };
  for (const person of PEOPLE) {
    process.stdout.write(`person ${person.id}\n`);
    try {
      const sourced = await sourcePerson(person);
      if (!sourced) {
        manifest.unmatchedPeople.push({ id: person.id, name: person.name, reason: "No confident Commons or official photo match" });
        continue;
      }
      const saved = await materialize(sourced);
      manifest.people[person.id] = saved;
    } catch (error) {
      manifest.unmatchedPeople.push({ id: person.id, name: person.name, reason: error.message });
    }
  }
  for (const show of SHOWS) {
    process.stdout.write(`show ${show.id}\n`);
    try {
      const sourced = await sourceShow(show);
      if (!sourced) {
        manifest.unmatchedShows.push({ id: show.id, name: show.name, reason: "No confident official logo or key art match" });
        continue;
      }
      const saved = await materialize(sourced);
      manifest.shows[show.id] = saved;
    } catch (error) {
      manifest.unmatchedShows.push({ id: show.id, name: show.name, reason: error.message });
    }
  }
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  console.log(JSON.stringify({
    people: Object.keys(manifest.people).length,
    shows: Object.keys(manifest.shows).length,
    unmatchedPeople: manifest.unmatchedPeople.length,
    unmatchedShows: manifest.unmatchedShows.length,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
