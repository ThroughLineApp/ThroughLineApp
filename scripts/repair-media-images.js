// Second pass: drop wrong matches, retry unmatched people and shows,
// and re-render show images so logos are contained rather than cropped.

"use strict";

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.join(__dirname, "..");
const MANIFEST = path.join(ROOT, "data/media/images.json");
const PEOPLE = JSON.parse(fs.readFileSync("/tmp/people.json", "utf8"));
const SHOWS = JSON.parse(fs.readFileSync("/tmp/shows.json", "utf8"));
const UA = "ThroughlineNews/1.0 (https://throughlinenews.org; media image sourcing)";
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const BAD_SHOWS = new Set([
  "show-fifth-column",
  "show-all-in",
  "show-state-of-the-union",
]);

function norm(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

async function getJson(url) {
  const response = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!response.ok) throw new Error(`${response.status}`);
  return response.json();
}

async function getBuffer(url) {
  const response = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow" });
  if (!response.ok) throw new Error(`${response.status} ${url}`);
  return Buffer.from(await response.arrayBuffer());
}

function commonsFileFromUrl(url) {
  try {
    const parsed = new URL(url);
    if (!parsed.pathname.includes("/commons/")) return null;
    const parts = decodeURIComponent(parsed.pathname).split("/");
    return parts[parts.length - 1].replace(/^\d+px-/, "");
  } catch {
    return null;
  }
}

async function commonsMeta(fileName) {
  const title = fileName.startsWith("File:") ? fileName : `File:${fileName}`;
  const url = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
    action: "query", titles: title, prop: "imageinfo", iiprop: "url|extmetadata", format: "json",
  });
  const data = await getJson(url);
  const page = Object.values(data.query?.pages || {})[0];
  const info = page?.imageinfo?.[0];
  if (!info) return null;
  const meta = info.extmetadata || {};
  const license = meta.LicenseShortName?.value || "";
  const artist = String(meta.Artist?.value || "").replace(/<[^>]+>/g, "").trim();
  return {
    filePage: `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
    downloadUrl: info.url,
    license: license || "See Commons file page",
    author: artist || "Wikimedia Commons contributor",
  };
}

async function wikiSearch(query) {
  const url = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({
    action: "query", generator: "search", gsrsearch: query, gsrlimit: "6",
    prop: "extracts|pageimages|description|info", exintro: "1", explaintext: "1", exchars: "360",
    piprop: "original|name", inprop: "url", format: "json",
  });
  const data = await getJson(url);
  return Object.values(data.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));
}

function personPageOk(page, person) {
  const title = page.title || "";
  const name = person.name;
  if (norm(title) !== norm(name) && !norm(title).startsWith(norm(name) + " ")) return false;
  const paren = title.match(/\(([^)]+)\)/);
  const blob = `${title} ${page.description || ""} ${page.extract || ""}`.toLowerCase();
  if (paren) {
    const tag = paren[1].toLowerCase();
    const allowed = /journalist|commentator|anchor|host|comedian|podcaster|politician|economist|writer|author|radio/;
    if (!allowed.test(tag) && !allowed.test(blob)) return false;
    if (/restaurateur|football|actor$|baseball|cricketer/.test(tag)) return false;
  }
  if (/restaurateur|footballer|baseball player/.test(blob) && !/journalist|commentator|politician|physician/.test(blob)) return false;
  return /journalist|anchor|host|podcast|commentator|correspondent|presenter|broadcaster|politician|economist|comedian|writer|author|minister|news/.test(blob);
}

async function savePerson(buffer, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await sharp(buffer, { failOn: "none", limitInputPixels: 80_000_000 })
    .rotate()
    .resize({ width: 400, height: 500, fit: "cover", position: "attention" })
    .webp({ quality: 82 })
    .toFile(dest);
}

async function saveShow(buffer, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  await sharp(buffer, { density: 200, failOn: "none", limitInputPixels: 80_000_000 })
    .rotate()
    .resize({ width: 400, height: 400, fit: "contain", background: { r: 17, g: 19, b: 26, alpha: 1 } })
    .webp({ quality: 84 })
    .toFile(dest);
}

async function sourcePerson(person) {
  const queries = [person.name, `${person.name} ${person.network_or_outlet}`, `${person.name} journalist`];
  for (const query of queries) {
    await sleep(100);
    let pages = [];
    try { pages = await wikiSearch(query); } catch { continue; }
    for (const page of pages) {
      if (!personPageOk(page, person)) continue;
      const original = page.original?.source;
      const file = commonsFileFromUrl(original || "");
      if (!file) continue;
      const meta = await commonsMeta(file);
      if (!meta?.downloadUrl) continue;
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
  return null;
}

function showPageOk(page, show) {
  const title = norm(page.title);
  const name = norm(show.name);
  if (!title || !name) return false;
  if (title === name) return true;
  if (title.startsWith(name + " ")) return true;
  // Allow a longer official title that contains every significant show token,
  // but never a shorter unrelated title such as "Podcast".
  const showTokens = name.split(" ").filter((part) => part.length > 2 && !["the", "and", "with"].includes(part));
  if (showTokens.length >= 2 && showTokens.every((token) => title.includes(token)) && title.length >= name.length - 2) return true;
  return false;
}

async function sourceShow(show) {
  await sleep(100);
  let pages = [];
  try { pages = await wikiSearch(`${show.name} ${show.network_or_outlet}`); } catch { pages = []; }
  if (!pages.length) {
    try { pages = await wikiSearch(show.name); } catch { pages = []; }
  }
  for (const page of pages) {
    if (!showPageOk(page, show)) continue;
    const blob = `${page.description || ""} ${page.extract || ""}`;
    if (!/show|program|programme|podcast|news|series|television|magazine|channel/i.test(blob)) continue;
    const original = page.original?.source;
    if (!original) continue;
    const file = commonsFileFromUrl(original);
    let downloadUrl = original;
    let credit = `Wikipedia, ${page.title}`;
    let sourceUrl = page.fullurl || `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`;
    if (file) {
      const meta = await commonsMeta(file);
      if (meta?.downloadUrl) {
        downloadUrl = meta.downloadUrl;
        credit = `${meta.author} / Wikimedia Commons, ${meta.license}`;
        sourceUrl = meta.filePage;
      }
    } else if (!original.includes("wikimedia.org")) {
      continue;
    }
    const logoLike = /logo|wordmark|\.svg/i.test(`${original} ${page.original?.source || ""}`);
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
  return null;
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, "utf8"));
  delete manifest.people["jill-stein"];
  fs.rmSync(path.join(ROOT, "public/media/people/jill-stein.webp"), { force: true });
  for (const id of BAD_SHOWS) {
    delete manifest.shows[id];
    fs.rmSync(path.join(ROOT, "public/media/shows", `${id}.webp`), { force: true });
  }

  const peopleById = Object.fromEntries(PEOPLE.map((row) => [row.id, row]));
  const showsById = Object.fromEntries(SHOWS.map((row) => [row.id, row]));

  for (const person of PEOPLE) {
    if (manifest.people[person.id]) continue;
    process.stdout.write(`retry person ${person.id}\n`);
    try {
      const sourced = await sourcePerson(person);
      if (!sourced) continue;
      const dest = path.join(ROOT, "public/media/people", `${person.id}.webp`);
      await savePerson(await getBuffer(sourced.downloadUrl), dest);
      manifest.people[person.id] = { ...sourced, publicUrl: `/media/people/${person.id}.webp` };
    } catch (error) {
      process.stdout.write(`  fail ${error.message}\n`);
    }
  }

  for (const show of SHOWS) {
    if (manifest.shows[show.id] && !BAD_SHOWS.has(show.id)) continue;
    process.stdout.write(`retry show ${show.id}\n`);
    try {
      const sourced = await sourceShow(show);
      if (!sourced) continue;
      const dest = path.join(ROOT, "public/media/shows", `${show.id}.webp`);
      await saveShow(await getBuffer(sourced.downloadUrl), dest);
      manifest.shows[show.id] = { ...sourced, publicUrl: `/media/shows/${show.id}.webp` };
    } catch (error) {
      process.stdout.write(`  fail ${error.message}\n`);
    }
  }

  // Re-render every show image with contain so logos are not cropped.
  for (const [id, item] of Object.entries(manifest.shows)) {
    try {
      const dest = path.join(ROOT, "public/media/shows", `${id}.webp`);
      const buffer = await getBuffer(item.downloadUrl);
      await saveShow(buffer, dest);
      const logoLike = item.imageKind === "logo" || /logo|wordmark|\.svg/i.test(item.downloadUrl || "");
      item.imageKind = logoLike ? "logo" : item.imageKind;
      process.stdout.write(`rerender show ${id}\n`);
    } catch (error) {
      process.stdout.write(`rerender fail ${id} ${error.message}\n`);
    }
  }

  manifest.unmatchedPeople = PEOPLE.filter((row) => !manifest.people[row.id]).map((row) => ({
    id: row.id, name: row.name, reason: "No confident free-license portrait match",
  }));
  manifest.unmatchedShows = SHOWS.filter((row) => !manifest.shows[row.id]).map((row) => ({
    id: row.id, name: row.name, reason: "No confident official show image match",
  }));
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
