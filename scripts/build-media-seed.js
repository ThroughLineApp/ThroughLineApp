// Build the commentator/show seed from the verified roster and the approved
// prototype data. Run: node scripts/build-media-seed.js

"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const ROSTER_PATH = path.join(ROOT, "data/media/roster_master.json");
const PROTO_PATH = path.join(ROOT, "data/media/prototype_page.tsx");
const OUT_PATH = path.join(ROOT, "data/media/seed.json");

const HOST_MAP = {
  pool: "tim-pool",
  pbd: "patrick-bet-david",
  shapiro: "ben-shapiro",
  cenk: "cenk-uygur",
  ana: "ana-kasparian",
  maher: "bill-maher",
  tapper: "jake-tapper",
  collins: "kaitlan-collins",
  joe: "joe-scarborough",
  tarlov: "jessica-tarlov",
  watters: "jesse-watters",
  gutfeld: "greg-gutfeld",
  perino: "dana-perino",
  ford: "harold-ford-jr",
  compagno: "emily-compagno",
  hasan: "hasan-piker",
  seder: "sam-seder",
  emma: "emma-vigeland",
};

const SHOW_MAP = {
  "show-tyt": "show-tyt",
  "show-mr": "show-majority-report",
  "show-five": "show-the-five",
  "show-hasan": "show-hasanabi",
  "show-timcast": "show-timcast-irl",
  "show-shapiro": "show-ben-shapiro",
  "show-pbd": "show-pbd-podcast",
  "show-maher": "show-real-time",
  "show-lead": "show-the-lead",
  "show-source": "show-the-source",
  "show-morningjoe": "show-morning-joe",
};

const PILLARS = [
  "economic", "healthcare", "climate", "criminal", "immigration", "foreign",
  "education", "freedom", "guns", "housing", "tech", "voting",
];

function extractLiteral(source, marker) {
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`Missing ${marker}`);
  const eq = source.indexOf("=", start);
  let i = eq + 1;
  while (source[i] && /\s/.test(source[i])) i += 1;
  const open = source[i];
  const close = open === "[" ? "]" : "}";
  let depth = 0;
  let inStr = null;
  let escape = false;
  for (let j = i; j < source.length; j += 1) {
    const ch = source[j];
    if (inStr) {
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inStr = ch;
      continue;
    }
    if (ch === open) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) {
        const literal = source.slice(i, j + 1);
        return Function(`"use strict"; return (${literal});`)();
      }
    }
  }
  throw new Error(`Unclosed literal for ${marker}`);
}

function slugify(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "show";
}

function initialsFor(name) {
  const parts = String(name || "").replace(/[^A-Za-z0-9 .'-]/g, " ").split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return "?";
}

function mediaCategory(value) {
  return String(value || "").startsWith("Mainstream") ? "Mainstream" : "Independent";
}

function subjectResponseFromDetail(detail) {
  const text = String(detail || "");
  const pool = text.match(/Pool stated[^.]*\./i);
  if (pool) return pool[0].replace(/\)+\.?$/, ".");
  const named = text.match(/([A-Z][A-Za-z .'-]{1,40}) (?:has )?stated[^.]*\./);
  if (named) return named[0];
  return null;
}

function rewriteCaveat(text) {
  if (!text) return null;
  return String(text)
    .replace(/ideological terms/gi, "its own descriptive terms")
    .replace(/ideologically/gi, "descriptively");
}

// Roster notes use "Left" as a verb. User-facing copy avoids that word.
function neutralizeCopy(text) {
  if (!text) return text;
  return String(text).replace(/\bLeft NBC News\b/g, "Departed NBC News");
}

function main() {
  const roster = JSON.parse(fs.readFileSync(ROSTER_PATH, "utf8"));
  const proto = fs.readFileSync(PROTO_PATH, "utf8");
  const funding = extractLiteral(proto, "const FUNDING_PROFILES");
  const commentators = extractLiteral(proto, "const COMMENTATORS");
  const shows = extractLiteral(proto, "const SHOWS");

  const peopleById = new Map(roster.entries.map((row) => [row.id, row]));
  if (peopleById.size !== 142) throw new Error(`Expected 142 people, got ${peopleById.size}`);

  const protoByHost = new Map();
  for (const row of commentators) protoByHost.set(row.id, row);

  const assessedPeople = new Set(Object.values(HOST_MAP));
  const people = roster.entries.map((row) => {
    const protoId = Object.keys(HOST_MAP).find((key) => HOST_MAP[key] === row.id);
    const fp = protoId ? funding[protoId] : null;
    const assessed = Boolean(fp);
    return {
      id: row.id,
      slug: row.id,
      name: row.name,
      role: row.role,
      media_category: row.mediaCategory,
      show_name: row.showName,
      network_or_outlet: row.networkOrOutlet,
      parent_or_funding_model: row.parentOrFundingModel,
      verified_status_note: neutralizeCopy(row.verified2026Status),
      bio: neutralizeCopy(fp?.bio || row.verified2026Status),
      photo_url: fp?.photoUrl || null,
      initials: fp?.initials || initialsFor(row.name),
      links: fp?.links || [],
      assessment_status: assessed ? "assessed" : "unassessed",
      published: true,
      editorial_status: "approved",
    };
  });

  const showsOut = [];
  const memberships = [];
  const membershipKeys = new Set();

  function addMembership(showId, commentatorId, role, sortOrder) {
    const key = `${showId}::${commentatorId}`;
    if (membershipKeys.has(key)) return;
    if (!peopleById.has(commentatorId)) throw new Error(`Unknown member ${commentatorId} on ${showId}`);
    membershipKeys.add(key);
    memberships.push({
      show_id: showId,
      commentator_id: commentatorId,
      role: role || peopleById.get(commentatorId).role,
      sort_order: sortOrder,
    });
  }

  for (const show of roster.shows) {
    showsOut.push({
      id: show.id,
      slug: show.id,
      name: show.name,
      media_category: show.mediaCategory,
      network_or_outlet: show.networkOrOutlet,
      parent_or_funding_model: show.parentOrFundingModel,
      bio: `${show.name} is ${show.mediaCategory === "Independent" ? "an independent" : "a network"} program on ${show.networkOrOutlet}.`,
      photo_url: null,
      image_kind: "logo",
      monogram: initialsFor(show.name),
      links: [],
      assessment_status: "unassessed",
      published: true,
      editorial_status: "approved",
    });
    show.memberIds.forEach((id, index) => addMembership(show.id, id, peopleById.get(id)?.role, index));
  }

  const showById = new Map(showsOut.map((row) => [row.id, row]));

  for (const show of shows) {
    const mappedId = SHOW_MAP[show.id];
    if (!mappedId) throw new Error(`No show map for ${show.id}`);
    const fp = funding[show.fpId];
    const existing = showById.get(mappedId);
    const hostIds = show.hostIds.map((id) => {
      if (id === "tyt") return null;
      const mapped = HOST_MAP[id];
      if (!mapped) throw new Error(`No host map for ${id}`);
      return mapped;
    }).filter(Boolean);

    const record = {
      id: mappedId,
      slug: mappedId,
      name: show.name,
      media_category: mediaCategory(fp.mediaType),
      network_or_outlet: show.network,
      parent_or_funding_model: fp.parentOrModel,
      bio: show.bio,
      photo_url: show.imageUrl || fp.photoUrl || null,
      image_kind: show.imageKind || "photo",
      monogram: show.monogram,
      links: show.links || [],
      assessment_status: "assessed",
      published: true,
      editorial_status: "approved",
      thumbprint_note: show.thumbprintNote,
      funding_profile_id: show.fpId,
    };

    if (existing) {
      Object.assign(existing, record, {
        media_category: existing.media_category,
        network_or_outlet: existing.network_or_outlet || show.network,
      });
    } else {
      showsOut.push(record);
      showById.set(mappedId, record);
    }

    hostIds.forEach((id, index) => addMembership(mappedId, id, peopleById.get(id)?.role, index));
  }

  // Solo shows for roster people who are not already on a directory show.
  // Also keep an unassessed person's primary roster show when they only appear on a panel.
  const covered = new Set(memberships.map((row) => row.commentator_id));
  for (const person of roster.entries) {
    const onPrimary = memberships.some((row) => {
      if (row.commentator_id !== person.id) return false;
      const show = showById.get(row.show_id);
      if (!show) return false;
      return show.name === person.showName || person.showName.includes(show.name) || show.name.includes(person.showName);
    });
    if (covered.has(person.id) && (assessedPeople.has(person.id) || onPrimary)) continue;
    const showId = `show-${slugify(person.showName)}`;
    if (!showById.has(showId)) {
      const record = {
        id: showId,
        slug: showId,
        name: person.showName,
        media_category: person.mediaCategory,
        network_or_outlet: person.networkOrOutlet,
        parent_or_funding_model: person.parentOrFundingModel,
        bio: neutralizeCopy(person.verified2026Status),
        photo_url: null,
        image_kind: "photo",
        monogram: initialsFor(person.showName),
        links: [],
        assessment_status: assessedPeople.has(person.id) ? "assessed" : "unassessed",
        published: true,
        editorial_status: "approved",
      };
      showsOut.push(record);
      showById.set(showId, record);
    }
    addMembership(showId, person.id, person.role, 0);
    covered.add(person.id);
  }

  const assessments = [];
  const receipts = [];
  const pillarScores = [];
  const pillarReceipts = [];

  function pushFundingAssessment(subjectType, subjectId, fp, summaryOverride) {
    assessments.push({
      subject_type: subjectType,
      subject_id: subjectId,
      transparency_level: fp.transparency,
      transparency_label: fp.transparencyLabel,
      influence_level: fp.influence,
      influence_label: fp.influenceLabel,
      parent_or_model: fp.parentOrModel,
      funding_summary: summaryOverride || fp.fundingSummary,
      assessed: true,
    });
    (fp.receipts || []).forEach((rc, index) => {
      receipts.push({
        subject_type: subjectType,
        subject_id: subjectId,
        kind: "funding",
        pillar: null,
        flag: "funding",
        label: rc.label,
        detail: rc.detail,
        url: rc.url,
        outlet: rc.outlet,
        source_date: null,
        subject_response: subjectResponseFromDetail(rc.detail),
        subject_response_url: null,
        sort_order: index,
      });
    });
  }

  for (const [protoId, personId] of Object.entries(HOST_MAP)) {
    const fp = funding[protoId];
    if (!fp) throw new Error(`Missing funding profile ${protoId}`);
    pushFundingAssessment("person", personId, fp);
    const thumb = protoByHost.get(protoId);
    if (!thumb) throw new Error(`Missing thumbprint ${protoId}`);
    for (const pillar of PILLARS) {
      const score = thumb.scores?.[pillar];
      pillarScores.push({
        subject_type: "person",
        subject_id: personId,
        pillar,
        score: score == null ? null : score,
        role_kind: thumb.role,
        note: score == null
          ? (thumb.role === "anchor" ? "No stated personal stance — news anchor" : "No citable position found in this pass")
          : null,
        caveat: rewriteCaveat(thumb.caveat),
      });
      const sources = thumb.evidence?.[pillar] || [];
      sources.forEach((src, index) => {
        pillarReceipts.push({
          subject_type: "person",
          subject_id: personId,
          kind: "pillar",
          pillar,
          flag: null,
          label: `${src.outlet} · ${src.date}`,
          detail: src.summary,
          url: src.url,
          outlet: src.outlet,
          source_date: src.date,
          subject_response: null,
          subject_response_url: null,
          sort_order: index,
        });
      });
    }
  }

  // Show-level funding uses the prototype funding profile attached to the show.
  for (const show of shows) {
    const mappedId = SHOW_MAP[show.id];
    const fp = funding[show.fpId];
    const showSummary = show.hostIds.length > 1
      ? `${show.name} is funded through ${fp.parentOrModel}.`
      : fp.fundingSummary;
    pushFundingAssessment("show", mappedId, fp, showSummary);
    const thumbId = show.thumbprintId;
    const thumb = protoByHost.get(thumbId);
    if (!thumb) continue;
    // Store show thumbprint against a synthetic commentator id only when the
    // show itself is the scored subject (TYT network). Otherwise the show page
    // points readers to host profiles.
    if (thumbId === "tyt") {
      for (const pillar of PILLARS) {
        const score = thumb.scores?.[pillar];
        pillarScores.push({
          subject_type: "show",
          subject_id: mappedId,
          pillar,
          score: score == null ? null : score,
          role_kind: "show",
          note: score == null ? "No citable position found in this pass" : null,
          caveat: rewriteCaveat(thumb.caveat),
        });
        (thumb.evidence?.[pillar] || []).forEach((src, index) => {
          pillarReceipts.push({
            subject_type: "show",
            subject_id: mappedId,
            kind: "pillar",
            pillar,
            flag: null,
            label: `${src.outlet} · ${src.date}`,
            detail: src.summary,
            url: src.url,
            outlet: src.outlet,
            source_date: src.date,
            subject_response: null,
            subject_response_url: null,
            sort_order: index,
          });
        });
      }
    }
  }

  // Mark assessed shows.
  const assessedShows = new Set(assessments.filter((row) => row.subject_type === "show").map((row) => row.subject_id));
  for (const show of showsOut) {
    show.assessment_status = assessedShows.has(show.id) ? "assessed" : "unassessed";
  }

  const seed = {
    generatedAt: new Date().toISOString(),
    counts: {
      people: people.length,
      shows: showsOut.length,
      memberships: memberships.length,
      assessments: assessments.length,
      fundingReceipts: receipts.length,
      pillarScores: pillarScores.length,
      pillarReceipts: pillarReceipts.length,
      assessedPeople: people.filter((row) => row.assessment_status === "assessed").length,
    },
    people,
    shows: showsOut,
    memberships,
    assessments,
    receipts: receipts.concat(pillarReceipts),
    pillarScores,
  };

  if (seed.counts.people !== 142) throw new Error("People count mismatch");
  if (seed.counts.assessedPeople !== 18) throw new Error(`Expected 18 assessed people, got ${seed.counts.assessedPeople}`);

  fs.writeFileSync(OUT_PATH, JSON.stringify(seed, null, 2));
  console.log(JSON.stringify(seed.counts, null, 2));
}

main();
