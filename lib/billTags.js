// Cached issue tags for one bill, shared by every politician who voted on it.
//
// Tags use the same keys as profiles.followed_dimensions. Congress.gov
// policyArea and legislative subjects are the free deterministic source.
// Title, summary, and committee rules fill gaps. A short Haiku call runs
// only when those rules find nothing, ANTHROPIC_API_KEY is set, and the
// result can be stored in bill_issue_tags. Sponsor party is never a tag.

"use strict";

const { confidentIssueTags, unmappedPolicyArea } = require("./issueConfidence");

const CONGRESS_API = "https://api.congress.gov/v3/bill";
const LLM_MODEL = process.env.BILL_TAG_MODEL || "claude-haiku-5-5";

const ISSUE_TAXONOMY = [
  {
    key: "economic",
    label: "Economic Policy",
    covers: "Taxes, spending, jobs, trade, banking, agriculture, transportation, and postal operations.",
  },
  {
    key: "healthcare",
    label: "Healthcare",
    covers: "Coverage, Medicare, Medicaid, drug prices, hospitals, mental health, and public health.",
  },
  {
    key: "climate",
    label: "Climate & Energy",
    covers: "Climate, energy, emissions, pollution, public lands, water, and wildlife conservation.",
  },
  {
    key: "criminal",
    label: "Criminal Justice",
    covers: "Crime, policing, sentencing, prisons, and drug enforcement.",
  },
  {
    key: "immigration",
    label: "Immigration",
    covers: "Borders, visas, asylum, refugees, citizenship, and deportation.",
  },
  {
    key: "foreign",
    label: "Foreign Policy",
    covers: "Defense, the armed forces, national security, foreign aid, and international affairs.",
  },
  {
    key: "education",
    label: "Education",
    covers: "K-12, higher education, student aid, and Pell Grants.",
  },
  {
    key: "freedom",
    label: "Personal Freedom",
    covers: "Civil rights and liberties, abortion, speech, and religion. Gun policy and data privacy have their own tags.",
  },
  {
    key: "guns",
    label: "Gun Policy",
    covers: "Firearms, ammunition, gun safety, and background checks.",
  },
  {
    key: "housing",
    label: "Housing & Urban",
    covers: "Housing finance, public and fair housing, mortgages, and homelessness.",
  },
  {
    key: "tech",
    label: "Tech & Privacy",
    covers: "Technology, telecommunications, cybersecurity, artificial intelligence, and data privacy.",
  },
  {
    key: "voting",
    label: "Electoral Rights",
    covers: "Voting rights, elections, ballots, and campaign finance.",
  },
];

const TAG_KEYS = ISSUE_TAXONOMY.map((item) => item.key);
const TAG_INDEX = new Map(TAG_KEYS.map((key, index) => [key, index]));

const SLUG_TO_TYPE = {
  "house-bill": "hr",
  "senate-bill": "s",
  "house-resolution": "hres",
  "senate-resolution": "sres",
  "house-joint-resolution": "hjres",
  "senate-joint-resolution": "sjres",
  "house-concurrent-resolution": "hconres",
  "senate-concurrent-resolution": "sconres",
};

const CODE_TO_TYPE = {
  HR: "hr",
  S: "s",
  HRES: "hres",
  SRES: "sres",
  HJRES: "hjres",
  SJRES: "sjres",
  HCONRES: "hconres",
  SCONRES: "sconres",
};

// CRS policy-area terms that name one Throughline topic. The others are too
// broad (Government Operations, Law, Congress) and wait for subjects or title.
const POLICY_AREA_TAGS = {
  health: ["healthcare"],
  immigration: ["immigration"],
  education: ["education"],
  "armed forces and national security": ["foreign"],
  "international affairs": ["foreign"],
  energy: ["climate"],
  "environmental protection": ["climate"],
  "public lands and natural resources": ["climate"],
  "water resources development": ["climate"],
  "housing and community development": ["housing"],
  "crime and law enforcement": ["criminal"],
  "economics and public finance": ["economic"],
  "finance and financial sector": ["economic"],
  taxation: ["economic"],
  commerce: ["economic"],
  "labor and employment": ["economic"],
  "foreign trade and international finance": ["economic"],
  "transportation and public works": ["economic"],
  "agriculture and food": ["economic"],
  "science, technology, communications": ["tech"],
  "civil rights and liberties, minority issues": ["freedom"],
  "social welfare": ["economic"],
};

// overlay rules may add a tag on top of a policy area. Broad rules run on
// subjects always, and on title or summary only when nothing official matched.
const SUBJECT_RULES = [
  { tags: ["healthcare"], overlay: true, re: /\b(medicare|medicaid|health care|healthcare|health insurance|health benefits|prescription drugs?|drug pric\w*|public health|mental health|affordable care|veterans health)\b/i },
  { tags: ["guns"], overlay: true, re: /\b(firearms?|guns?|gun control|gun safety|assault weapons?|ammunition|second amendment)\b/i },
  { tags: ["immigration"], overlay: true, re: /\b(immigration|immigrants?|asylum|refugees?|border security|undocumented|deportation|citizenship|customs and border)\b/i },
  { tags: ["immigration"], overlay: false, re: /\bvisas?\b/i },
  { tags: ["climate"], overlay: true, re: /\b(climate change|greenhouse|renewable energy|clean energy|fossil fuels?|carbon emissions?|environmental protection|air pollution|clean water|public lands|endangered species|offshore drilling|oil and gas)\b/i },
  { tags: ["education"], overlay: true, re: /\b(student loans?|student aid|pell grants?|higher education|elementary and secondary education|public education|department of education)\b/i },
  { tags: ["voting"], overlay: true, re: /\b(voting rights|voter registration|voters?|campaign finance|electoral college|ballot access|elections?, voting)\b/i },
  { tags: ["freedom"], overlay: true, re: /\b(civil rights|civil liberties|abortion|reproductive|free speech|religious freedom|first amendment)\b/i },
  { tags: ["housing"], overlay: true, re: /\b(public housing|fair housing|housing finance|housing assistance|home ownership|mortgages?|homelessness|low-income housing)\b/i },
  { tags: ["housing"], overlay: false, re: /\bhousing\b/i },
  { tags: ["tech"], overlay: true, re: /\b(artificial intelligence|cybersecurity|cyber security|computer security|data privacy|data breach|semiconductors?|telecommunications|broadband|social media|encryption)\b/i },
  { tags: ["foreign"], overlay: false, re: /\b(national defense|defense spending|armed forces|department of defense|military operations|foreign aid|foreign assistance|\bnato\b|national security)\b/i },
  { tags: ["economic"], overlay: false, re: /\b(tax(?:es|ation)?|tariffs?|minimum wage|unemployment|small business|banking|financial regulation|appropriations?|farm bill|trade agreement|infrastructure|social security|postal service)\b/i },
  { tags: ["criminal"], overlay: false, re: /\b(criminal justice|criminal procedure|law enforcement|sentencing|incarceration|prisons?|policing|controlled substances|fentanyl)\b/i },
];

const COMMITTEE_RULES = [
  { tags: ["foreign"], re: /armed services|foreign relations|foreign affairs/i },
  { tags: ["healthcare"], re: /veterans/i },
  { tags: ["education"], re: /\beducation\b/i },
  { tags: ["economic"], re: /financial services|ways and means|small business|banking, housing/i },
  { tags: ["climate"], re: /natural resources|environment and public works/i },
  { tags: ["tech"], re: /science, space|science and technology/i },
  { tags: ["economic"], re: /transportation and infrastructure|\bagriculture\b/i },
];

const CEREMONIAL = /\b(?:designate|rename|name) the (?:facility|building|post office)\b|\bcongressional gold medal\b|\bcommemorative coin\b/i;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function asArray(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (Array.isArray(value.item)) return value.item;
  if (typeof value === "object") return [value];
  return [];
}

function clip(value, max) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  return text.length > max ? text.slice(0, max) : text;
}

function stripHtml(value) {
  return String(value || "")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeTagList(value) {
  const list = Array.isArray(value) ? value : [];
  const found = new Set();
  for (const item of list) {
    const key = String(item || "").trim().toLowerCase();
    if (TAG_INDEX.has(key)) found.add(key);
  }
  return TAG_KEYS.filter((key) => found.has(key));
}

function legislationParts(value) {
  const text = String(value || "").toUpperCase().replace(/\./g, " ").replace(/\s+/g, " ").trim()
    .replace(/\bH\s*CON\s*RES\b/g, "HCONRES")
    .replace(/\bS\s*CON\s*RES\b/g, "SCONRES")
    .replace(/\bH\s*J\s*RES\b/g, "HJRES")
    .replace(/\bS\s*J\s*RES\b/g, "SJRES")
    .replace(/\bH\s*RES\b/g, "HRES")
    .replace(/\bS\s*RES\b/g, "SRES")
    .replace(/\bH\s*R\b/g, "HR");
  const match = text.match(/\b(HCONRES|SCONRES|HJRES|SJRES|HRES|SRES|HR|S)\s*(\d+)\b/);
  if (!match) return null;
  return { type: CODE_TO_TYPE[match[1]], number: String(Number(match[2])) };
}

function billFromLink(value) {
  const text = String(value || "");
  const slug = text.match(/\/bill\/(\d+)(?:st|nd|rd|th)?-congress\/([a-z-]+)\/(\d+)/i);
  if (slug && SLUG_TO_TYPE[slug[2].toLowerCase()]) {
    return {
      congress: Number(slug[1]),
      type: SLUG_TO_TYPE[slug[2].toLowerCase()],
      number: String(Number(slug[3])),
    };
  }
  const short = text.match(/\/bill\/(\d+)\/([a-z]+)\/(\d+)/i);
  if (short && CODE_TO_TYPE[short[2].toUpperCase()]) {
    return {
      congress: Number(short[1]),
      type: CODE_TO_TYPE[short[2].toUpperCase()],
      number: String(Number(short[3])),
    };
  }
  return null;
}

function parseBill(input) {
  if (!input || typeof input !== "object") return null;
  const fromLink = billFromLink(input.bill_link || input.link || input.url);
  if (fromLink) {
    return { ...fromLink, key: `${fromLink.congress}:${fromLink.type}:${fromLink.number}` };
  }
  const congress = Number(input.congress);
  const explicit = String(input.type || "");
  const resolvedType = SLUG_TO_TYPE[explicit.toLowerCase()] || CODE_TO_TYPE[explicit.toUpperCase()] || null;
  const number = Number(input.number);
  if (congress && resolvedType && Number.isInteger(number) && number > 0) {
    return { congress, type: resolvedType, number: String(number), key: `${congress}:${resolvedType}:${number}` };
  }
  const parts = legislationParts(input.bill_id || input.legislation || input.issue || input.bill_name || input.bill_name_enriched);
  if (parts && congress) {
    return { congress, type: parts.type, number: parts.number, key: `${congress}:${parts.type}:${parts.number}` };
  }
  return null;
}

function canonicalBillKey(input) {
  return parseBill(input)?.key || null;
}

function namesFrom(value) {
  return asArray(value).map((item) => {
    if (typeof item === "string") return item.trim();
    return String(item?.name || "").trim();
  }).filter(Boolean);
}

function policyAreaOf(value) {
  if (!value) return null;
  if (typeof value === "string") return value.trim() || null;
  return String(value.name || "").trim() || null;
}

function congressTitles(titles) {
  const body = titles?.titles || titles || [];
  return Array.isArray(body) ? body : [];
}

function shortTitleFromMetadata(metadata, billId) {
  const { billRecordShortTitle } = require("./refreshVotes");
  return billRecordShortTitle({
    titles: metadata?.titles,
    currentTitle: metadata?.shortTitle || metadata?.title,
    billId,
  });
}

function metadataFromCongress({ bill, subjects, summaries, committees, titles } = {}) {
  const billBody = bill?.bill || bill || {};
  const subjectBody = subjects?.subjects || subjects || {};
  const summaryBody = summaries?.summaries || summaries || [];
  const summaryList = asArray(Array.isArray(summaryBody) ? summaryBody : summaryBody.summary || summaryBody);
  const latest = summaryList.slice().sort((a, b) => String(b?.updateDate || "").localeCompare(String(a?.updateDate || "")))[0];
  const committeeBody = committees?.committees || committees || [];
  const sponsors = asArray(billBody.sponsors).map((sponsor) => {
    const name = sponsor.fullName || [sponsor.firstName, sponsor.lastName].filter(Boolean).join(" ");
    const place = [sponsor.party, sponsor.state].filter(Boolean).join("-");
    return place ? `${name} (${place})` : name;
  }).filter(Boolean);
  const listed = congressTitles(titles);
  return {
    fromCongress: true,
    title: billBody.title || null,
    titles: listed,
    shortTitle: shortTitleFromMetadata({ titles: listed, title: billBody.title }, null),
    policyArea: policyAreaOf(billBody.policyArea) || policyAreaOf(subjectBody.policyArea),
    subjects: namesFrom(subjectBody.legislativeSubjects),
    summary: stripHtml(latest?.text || ""),
    committees: namesFrom(Array.isArray(committeeBody) ? committeeBody : committeeBody.item),
    sponsors,
  };
}

function metadataFromText(input) {
  return {
    fromCongress: false,
    title: input?.bill_title || input?.bill_name_enriched || input?.bill_name || input?.title || "",
    titles: Array.isArray(input?.titles) ? input.titles : [],
    shortTitle: input?.shortTitle || input?.short_title || null,
    policyArea: policyAreaOf(input?.policyArea),
    subjects: namesFrom(input?.subjects),
    summary: stripHtml(input?.summary || ""),
    committees: namesFrom(input?.committees),
    sponsors: namesFrom(input?.sponsors),
  };
}

function addTags(set, tags) {
  for (const tag of tags || []) set.add(tag);
}

function rulesHit(text, { overlayOnly = false } = {}) {
  const found = [];
  if (!text) return found;
  for (const rule of SUBJECT_RULES) {
    if (overlayOnly && !rule.overlay) continue;
    if (rule.re.test(text)) found.push(...rule.tags);
  }
  return found;
}

function mapBillMetadata(input) {
  const meta = input?.fromCongress || input?.subjects || input?.policyArea || input?.title
    ? {
      title: input.title || "",
      policyArea: policyAreaOf(input.policyArea),
      subjects: namesFrom(input.subjects),
      summary: stripHtml(input.summary || ""),
      committees: namesFrom(input.committees),
      sponsors: namesFrom(input.sponsors),
    }
    : metadataFromText(input);
  const ceremonial = CEREMONIAL.test(meta.title || "");
  const official = new Set();
  const area = String(meta.policyArea || "").trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(POLICY_AREA_TAGS, area)) {
    addTags(official, POLICY_AREA_TAGS[area]);
  }
  const subjectText = meta.subjects.join("\n");
  addTags(official, rulesHit(subjectText));

  const prose = [meta.title, meta.summary].filter(Boolean).join("\n");
  const extra = new Set();
  if (official.size) {
    addTags(extra, rulesHit(prose, { overlayOnly: true }));
  } else if (!ceremonial) {
    addTags(extra, rulesHit(prose));
    if (!extra.size) {
      const committeeText = meta.committees.join("\n");
      for (const rule of COMMITTEE_RULES) {
        if (rule.re.test(committeeText)) addTags(extra, rule.tags);
      }
    }
  }

  const mapped = normalizeTagList([...official, ...extra]);
  // A side subject such as "Higher education" on a sports bill is not the topic.
  const issue_tags = unmappedPolicyArea(meta.policyArea)
    ? confidentIssueTags({ tags: mapped, title: meta.title, policyArea: meta.policyArea })
    : mapped;
  return {
    issue_tags,
    policy_area: meta.policyArea || null,
    bill_title: clip(meta.title, 500),
    subjects: meta.subjects || [],
    source: official.size ? "congress_gov" : "rules",
    // Naming bills are common and are not worth a model call.
    // An unmapped policy area stays untagged instead of asking the model to guess.
    deferToLlm: issue_tags.length === 0 && !ceremonial && !unmappedPolicyArea(meta.policyArea),
  };
}

function safeUrl(url) {
  return String(url || "").split("?")[0];
}

async function fetchJson(url, fetchImpl) {
  const response = await fetchImpl(url, { headers: { "User-Agent": "Throughline/1.0" } });
  if (response.status === 429) {
    await sleep(1500);
    const again = await fetchImpl(url, { headers: { "User-Agent": "Throughline/1.0" } });
    if (!again.ok) throw new Error(`HTTP ${again.status} for ${safeUrl(url)}`);
    return again.json();
  }
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${safeUrl(url)}`);
  return response.json();
}

async function fetchCongressBill(parsed, apiKey, { fetchImpl = fetch, pauseMs = 120 } = {}) {
  if (!apiKey) throw new Error("CONGRESS_API_KEY is not set");
  const root = `${CONGRESS_API}/${parsed.congress}/${parsed.type}/${parsed.number}`;
  const key = encodeURIComponent(apiKey);
  const bill = await fetchJson(`${root}?format=json&api_key=${key}`, fetchImpl);
  if (pauseMs) await sleep(pauseMs);
  const subjects = await fetchJson(`${root}/subjects?format=json&api_key=${key}`, fetchImpl);
  if (pauseMs) await sleep(pauseMs);
  const summaries = await fetchJson(`${root}/summaries?format=json&limit=5&api_key=${key}`, fetchImpl);
  if (pauseMs) await sleep(pauseMs);
  const committees = await fetchJson(`${root}/committees?format=json&api_key=${key}`, fetchImpl);
  if (pauseMs) await sleep(pauseMs);
  let titles = { titles: [] };
  try {
    titles = await fetchJson(`${root}/titles?format=json&limit=250&api_key=${key}`, fetchImpl);
  } catch (_) {
    titles = { titles: [] };
  }
  return metadataFromCongress({ bill, subjects, summaries, committees, titles });
}

function llmPrompt(metadata) {
  const guide = ISSUE_TAXONOMY.map((item) => `${item.key}: ${item.label}. ${item.covers}`).join("\n");
  return [
    "Assign Throughline issue tags for one U.S. bill.",
    "Return JSON only, with no markdown: {\"issue_tags\":[\"healthcare\"]}",
    "Use zero to three keys from this list. If nothing fits, return an empty list. Do not invent keys.",
    "Do not choose a tag because of the sponsor's party.",
    "",
    guide,
    "",
    `Title: ${metadata.title || ""}`,
    `Policy area: ${metadata.policyArea || ""}`,
    `Subjects: ${(metadata.subjects || []).join("; ")}`,
    `Committees: ${(metadata.committees || []).join("; ")}`,
    `Sponsors: ${(metadata.sponsors || []).join("; ")}`,
    `Summary: ${String(metadata.summary || "").slice(0, 1200)}`,
  ].join("\n");
}

function textFromAnthropic(data) {
  const blocks = Array.isArray(data?.content) ? data.content : [];
  return blocks.map((block) => block?.text || "").join("\n");
}

function parseLlmTags(text) {
  const match = String(text || "").match(/\{[\s\S]*\}/);
  if (!match) throw new Error("model did not return JSON");
  const parsed = JSON.parse(match[0]);
  return normalizeTagList(parsed.issue_tags || parsed.tags || []);
}

async function classifyWithLlm(metadata, { apiKey, fetchImpl = fetch, model = LLM_MODEL } = {}) {
  if (!apiKey) return [];
  const body = {
    model,
    max_tokens: 256,
    messages: [{ role: "user", content: llmPrompt(metadata) }],
  };
  const send = (payload) => fetchImpl("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify(payload),
  });
  let response = await send({ ...body, output_config: { effort: "low" } });
  if (response.status === 400) response = await send(body);
  if (!response.ok) throw new Error(`HTTP ${response.status} from Anthropic`);
  const data = await response.json();
  return parseLlmTags(textFromAnthropic(data));
}

function cacheRowFrom(record) {
  if (!record) return null;
  return {
    bill_key: record.bill_key,
    issue_tags: normalizeTagList(record.issue_tags),
    policy_area: record.policy_area || null,
    bill_title: record.bill_title || null,
    short_title: record.short_title || null,
    subjects: Array.isArray(record.subjects) ? record.subjects : [],
    source: record.source || "rules",
    tagged_at: record.tagged_at || null,
  };
}

async function tagBills(bills, options = {}) {
  const fetchImpl = options.fetchImpl || fetch;
  const pauseMs = options.pauseMs ?? 0;
  const fetchMetadata = options.fetchMetadata || ((parsed, apiKey, opts) => fetchCongressBill(parsed, apiKey, opts));
  const classify = options.classifyWithLlm || classifyWithLlm;
  const readCache = options.readCache || (async () => new Map());
  const writeCache = options.writeCache || (async () => {});
  const log = options.log || (() => {});
  const groups = new Map();
  let unkeyed = 0;
  for (const bill of bills || []) {
    const parsed = parseBill(bill);
    if (!parsed) {
      unkeyed += 1;
      continue;
    }
    if (!groups.has(parsed.key)) groups.set(parsed.key, { parsed, sample: bill });
  }
  const keys = [...groups.keys()];
  const cached = await readCache(keys);
  const cacheMap = cached instanceof Map ? cached : new Map(Object.entries(cached || {}));
  const force = options.forceKeys instanceof Set ? options.forceKeys : new Set(options.forceKeys || []);
  const byKey = new Map();
  const stats = {
    unique: keys.length,
    unkeyed,
    cacheHits: 0,
    fetched: 0,
    llmCalls: 0,
    failed: 0,
  };

  for (const key of keys) {
    if (cacheMap.has(key) && !force.has(key)) {
      const cached = cacheRowFrom(cacheMap.get(key));
      if (cached.short_title) {
        byKey.set(key, { ...cached, cached: true });
        stats.cacheHits += 1;
        continue;
      }
      const { parsed, sample } = groups.get(key);
      let metadata = null;
      if (options.congressApiKey) {
        try {
          metadata = await fetchMetadata(parsed, options.congressApiKey, { fetchImpl, pauseMs });
          stats.fetched += 1;
        } catch (err) {
          stats.failed += 1;
          log(`bill ${key} short title failed: ${err.message}`);
        }
      }
      if (!metadata) metadata = metadataFromText(sample || cached);
      const filled = {
        ...cached,
        short_title: shortTitleFromMetadata({
          titles: metadata.titles,
          title: metadata.shortTitle || metadata.title || cached.bill_title,
          shortTitle: metadata.shortTitle,
        }, parsed.billId || sample?.bill_id || sample?.legislation),
      };
      if (filled.short_title) {
        try {
          await writeCache(filled);
        } catch (err) {
          log(`bill ${key} short title cache write failed: ${err.message}`);
        }
      }
      byKey.set(key, { ...filled, cached: true });
      stats.cacheHits += 1;
      continue;
    }
    const { parsed, sample } = groups.get(key);
    let metadata = null;
    let fetchFailed = false;
    if (sample?.metadata) {
      metadata = {
        ...metadataFromText(sample.metadata),
        fromCongress: Boolean(sample.metadata.fromCongress),
        title: sample.metadata.title || sample.metadata.bill_title || "",
        titles: Array.isArray(sample.metadata.titles) ? sample.metadata.titles : [],
        shortTitle: sample.metadata.shortTitle || sample.metadata.short_title || null,
      };
    } else if (options.congressApiKey) {
      try {
        metadata = await fetchMetadata(parsed, options.congressApiKey, { fetchImpl, pauseMs });
        stats.fetched += 1;
      } catch (err) {
        fetchFailed = true;
        stats.failed += 1;
        log(`bill ${key} metadata failed: ${err.message}`);
      }
    }
    if (!metadata) metadata = metadataFromText(sample);
    let mapped = mapBillMetadata(metadata);
    let llmFailed = false;
    const llmKey = typeof options.llmEnabled === "function" ? options.llmEnabled() : options.anthropicApiKey;
    // The model only sees a fetched Congress.gov record. A roll-call question
    // such as "On Passage" is not enough, and a failed fetch is not cached.
    if (mapped.deferToLlm && llmKey && !fetchFailed && metadata?.fromCongress) {
      try {
        const llmTags = await classify(metadata, { apiKey: llmKey, fetchImpl, model: options.model });
        stats.llmCalls += 1;
        mapped = { ...mapped, issue_tags: normalizeTagList(llmTags), source: "llm" };
      } catch (err) {
        llmFailed = true;
        stats.failed += 1;
        log(`bill ${key} llm failed: ${err.message}`);
      }
    }
    const row = {
      bill_key: key,
      issue_tags: mapped.issue_tags,
      policy_area: mapped.policy_area,
      bill_title: mapped.bill_title,
      short_title: shortTitleFromMetadata({
        titles: metadata.titles,
        title: metadata.shortTitle || mapped.bill_title || metadata.title,
        shortTitle: metadata.shortTitle,
      }, sample?.bill_id || sample?.legislation || parsed.key),
      subjects: mapped.subjects || metadata.subjects || [],
      source: mapped.source,
      tagged_at: new Date().toISOString(),
    };
    const durable = !fetchFailed && !llmFailed && (metadata.fromCongress || Boolean(sample?.metadata) || row.source === "llm");
    if (durable) {
      try {
        await writeCache(row);
      } catch (err) {
        log(`bill ${key} cache write failed: ${err.message}`);
      }
    }
    byKey.set(key, { ...row, cached: false });
  }

  return { byKey, stats };
}

function missingRelation(error, name) {
  const message = `${error?.message || ""} ${error?.code || ""} ${error?.details || ""}`;
  return new RegExp(name, "i").test(message) && /schema cache|does not exist|relation|could not find|PGRST/i.test(message);
}

function supabaseBillTagCache(supabase) {
  const state = { disabled: false };
  return {
    state,
    llmEnabled() {
      return !state.disabled;
    },
    async readCache(keys) {
      const found = new Map();
      if (!keys?.length || state.disabled) return found;
      for (let i = 0; i < keys.length; i += 100) {
        const chunk = keys.slice(i, i + 100);
        let { data, error } = await supabase
          .from("bill_issue_tags")
          .select("bill_key, issue_tags, policy_area, bill_title, short_title, subjects, source, tagged_at")
          .in("bill_key", chunk);
        if (error && /subjects|short_title/i.test(error.message || "")) {
          const retry = await supabase
            .from("bill_issue_tags")
            .select("bill_key, issue_tags, policy_area, bill_title, subjects, source, tagged_at")
            .in("bill_key", chunk);
          data = retry.data;
          error = retry.error;
        }
        if (error) {
          if (missingRelation(error, "bill_issue_tags")) {
            state.disabled = true;
            return new Map();
          }
          throw new Error(error.message);
        }
        for (const row of data || []) found.set(row.bill_key, cacheRowFrom(row));
      }
      return found;
    },
    async writeCache(row) {
      if (state.disabled) return;
      const { error } = await supabase.from("bill_issue_tags").upsert({
        bill_key: row.bill_key,
        issue_tags: row.issue_tags,
        policy_area: row.policy_area,
        bill_title: row.bill_title,
        short_title: row.short_title || null,
        subjects: row.subjects || [],
        source: row.source,
        tagged_at: row.tagged_at,
      }, { onConflict: "bill_key" });
      if (error && /subjects/i.test(error.message || "") && !/short_title/i.test(error.message || "")) {
        const retry = await supabase.from("bill_issue_tags").upsert({
          bill_key: row.bill_key,
          issue_tags: row.issue_tags,
          policy_area: row.policy_area,
          bill_title: row.bill_title,
          short_title: row.short_title || null,
          source: row.source,
          tagged_at: row.tagged_at,
        }, { onConflict: "bill_key" });
        if (retry.error && /short_title/i.test(retry.error.message || "")) {
          const withoutShort = await supabase.from("bill_issue_tags").upsert({
            bill_key: row.bill_key,
            issue_tags: row.issue_tags,
            policy_area: row.policy_area,
            bill_title: row.bill_title,
            source: row.source,
            tagged_at: row.tagged_at,
          }, { onConflict: "bill_key" });
          if (withoutShort.error) throw new Error(withoutShort.error.message);
          return;
        }
        if (retry.error) throw new Error(retry.error.message);
        return;
      }
      if (error && /short_title/i.test(error.message || "")) {
        const retry = await supabase.from("bill_issue_tags").upsert({
          bill_key: row.bill_key,
          issue_tags: row.issue_tags,
          policy_area: row.policy_area,
          bill_title: row.bill_title,
          subjects: row.subjects || [],
          source: row.source,
          tagged_at: row.tagged_at,
        }, { onConflict: "bill_key" });
        if (retry.error) throw new Error(retry.error.message);
        return;
      }
      if (error) {
        if (missingRelation(error, "bill_issue_tags")) {
          state.disabled = true;
          return;
        }
        throw new Error(error.message);
      }
    },
  };
}

module.exports = {
  ISSUE_TAXONOMY,
  TAG_KEYS,
  LLM_MODEL,
  canonicalBillKey,
  legislationParts,
  parseBill,
  mapBillMetadata,
  metadataFromCongress,
  normalizeTagList,
  fetchCongressBill,
  classifyWithLlm,
  tagBills,
  supabaseBillTagCache,
  stripHtml,
};
