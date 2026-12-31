// node scripts/test-landing.js
// Hero search routing, explore q prefill, quiz interrupt removal, chamber labels.

const assert = require("assert");
const fs = require("fs");
const path = require("path");

if (!process.execArgv.includes("--disable-warning=MODULE_TYPELESS_PACKAGE_JSON")) {
  const { spawnSync } = require("child_process");
  const result = spawnSync(
    process.execPath,
    ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", __filename],
    { stdio: "inherit" }
  );
  process.exit(result.status ?? 1);
}

const root = path.join(__dirname, "..");

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

async function main() {
  const hero = read("components/HeroLanding.jsx");
  assert.ok(hero.includes("@media (max-width: 768px)"));
  assert.ok(!hero.includes("gridTemplateColumns: isMobile"));
  assert.ok(read("pages/explore.jsx").includes("tl-sort-group"));
  const { chamberLabel, chamberAbbrev, isSenateChamber } = await import("../lib/chamber.js");
  const {
    resolveHeroSearch,
    exploreHrefForQuery,
    exploreSearchFromQuery,
    isFiveDigitZip,
  } = await import("../lib/heroSearch.js");
  const { assembleHomeFeedCards, hasEarlyQuizInterrupt, OPTIONAL_QUIZ_AFTER } = await import("../lib/homeFeed.js");

  // Chamber labels accept Senate/senate/House/house.
  assert.strictEqual(chamberLabel("Senate"), "Senate");
  assert.strictEqual(chamberLabel("senate"), "Senate");
  assert.strictEqual(chamberLabel("SENATE"), "Senate");
  assert.strictEqual(chamberLabel("House"), "House");
  assert.strictEqual(chamberLabel("house"), "House");
  assert.strictEqual(chamberAbbrev("Senate"), "Sen.");
  assert.strictEqual(chamberAbbrev("senate"), "Sen.");
  assert.strictEqual(chamberAbbrev("House"), "Rep.");
  assert.strictEqual(isSenateChamber("Senate"), true);
  assert.strictEqual(isSenateChamber("House"), false);

  // The old case-sensitive check treated "Senate" as House.
  const buggy = (chamber) => (chamber === "senate" ? "Senate" : "House");
  assert.strictEqual(buggy("Senate"), "House");
  assert.strictEqual(chamberLabel("Senate"), "Senate");

  // Hero search: 5-digit ZIP stays on the home feed. Names go to /explore?q=.
  assert.deepStrictEqual(resolveHeroSearch(""), { type: "empty" });
  assert.deepStrictEqual(resolveHeroSearch("   "), { type: "empty" });
  assert.deepStrictEqual(resolveHeroSearch("40202"), { type: "zip", zip: "40202" });
  assert.deepStrictEqual(resolveHeroSearch(" 40202 "), { type: "zip", zip: "40202" });
  assert.strictEqual(isFiveDigitZip("4020"), false);
  assert.strictEqual(isFiveDigitZip("402021"), false);
  assert.deepStrictEqual(resolveHeroSearch("Rand Paul"), {
    type: "explore",
    query: "Rand Paul",
    href: "/explore?q=Rand%20Paul",
  });
  assert.strictEqual(exploreHrefForQuery("KY-04"), "/explore?q=KY-04");
  assert.strictEqual(exploreSearchFromQuery({ q: "Rand Paul" }), "Rand Paul");
  assert.strictEqual(exploreSearchFromQuery({ q: ["Massie"] }), "Massie");
  assert.strictEqual(exploreSearchFromQuery({}), "");

  // Quiz is optional and never interrupts the first receipts.
  const events = Array.from({ length: 10 }, (_, i) => ({ id: `e${i}` }));
  const signedOut = assembleHomeFeedCards(events, { includeOptionalQuiz: true });
  assert.strictEqual(hasEarlyQuizInterrupt(signedOut), false);
  assert.ok(signedOut.slice(0, 2).every((card) => card.type === "receipt"));
  const quizIndex = signedOut.findIndex((card) => card.type === "optional_quiz");
  assert.ok(quizIndex >= OPTIONAL_QUIZ_AFTER, `quiz card landed too early at ${quizIndex}`);
  const signedIn = assembleHomeFeedCards(events, { includeOptionalQuiz: false });
  assert.strictEqual(signedIn.some((card) => card.type === "optional_quiz"), false);
  assert.strictEqual(signedIn.length, 10);

  const indexSrc = read("pages/index.jsx");
  const exploreSrc = read("pages/explore.jsx");
  const feedSrc = read("pages/feed.jsx");
  const heroSrc = read("components/HeroLanding.jsx");
  const notFoundSrc = read("pages/404.jsx");

  assert.ok(heroSrc.includes("/videos/hero-walkup-v10.mp4"));
  assert.ok(heroSrc.includes("/videos/hero-walkup-v10.webp"));
  assert.ok(heroSrc.includes("/images/hero-walkup-v10-poster.jpg"));
  assert.ok(!heroSrc.includes("/videos/hero-nascar-front-30fps.mp4"));
  assert.ok(!heroSrc.includes("/videos/hero-nascar-front-30fps.webp"));
  assert.ok(!heroSrc.includes("/videos/hero-nascar-front.webp"));
  assert.ok(!heroSrc.includes("/videos/hero-nascar.webp"));
  assert.ok(heroSrc.includes("reduceMotion"));
  assert.ok(heroSrc.includes("useWebpFallback"));
  assert.ok(heroSrc.includes("object-cover"));
  assert.ok(heroSrc.includes("object-center"));
  assert.ok(/<video[\s>]/i.test(heroSrc));
  assert.ok(heroSrc.includes('type="video/mp4"'));
  assert.ok(heroSrc.includes("autoPlay"));
  assert.ok(heroSrc.includes("muted"));
  assert.ok(heroSrc.includes("playsInline"));
  assert.ok(heroSrc.includes('preload="auto"'));
  assert.ok(heroSrc.includes("disablePictureInPicture"));
  assert.ok(heroSrc.includes("disableRemotePlayback"));
  assert.ok(heroSrc.includes("controls={false}"));
  assert.ok(!/\bloop\b/.test(heroSrc));
  assert.ok(heroSrc.includes("video.muted = true"));
  assert.ok(heroSrc.includes("video.defaultMuted = true"));
  assert.ok(heroSrc.includes('video.setAttribute(\'muted\', \'\')') || heroSrc.includes('video.setAttribute("muted", "")'));
  assert.ok(heroSrc.includes("playsinline"));
  assert.ok(heroSrc.includes("webkit-playsinline"));
  assert.ok(heroSrc.includes(".play()"));
  assert.ok(heroSrc.includes("onEnded"));
  assert.ok(heroSrc.includes("video.ended"));
  assert.ok(heroSrc.includes("3500"));
  assert.ok(heroSrc.includes("3350"));
  assert.ok(heroSrc.includes("onLoad"));
  assert.ok(!heroSrc.includes("hero-nascar-closeup.jpg"));
  assert.ok(!heroSrc.includes("holdPoster"));
  assert.ok(!heroSrc.includes("/videos/hero-nascar.mp4"));
  assert.ok(!/\bReplay\b/.test(heroSrc));
  assert.ok(!/\bSkip\b/.test(heroSrc));
  assert.ok(!/Play walk-up/.test(heroSrc));
  assert.ok(!/>\s*Play\s*</.test(heroSrc));
  assert.ok(!/>\s*Replay\s*</.test(heroSrc));
  assert.ok(!/>\s*Skip\s*</.test(heroSrc));
  assert.ok(!heroSrc.includes("autoplayBlocked"));
  assert.ok(heroSrc.includes("Every vote has a price. We show you the receipt."));
  assert.ok(heroSrc.includes("Search your politician"));
  assert.ok(heroSrc.includes('placeholder="Name or ZIP code"'));
  assert.ok(heroSrc.includes("See the receipts"));
  assert.ok(heroSrc.includes("Browse politicians"));
  assert.ok(heroSrc.includes("prefers-reduced-motion"));
  assert.ok(heroSrc.includes("tl-hero-landed"));
  assert.ok(heroSrc.includes("tl-hero-playing"));
  assert.ok(!/\bcorrupt/i.test(indexSrc.replace(/ReceiptFeedCard/g, "")));
  assert.ok(!/\bcorrupt/i.test(heroSrc));
  assert.ok(!indexSrc.includes("CorruptionCard"));
  assert.ok(!indexSrc.includes("quiz_prompt"));
  assert.ok(!indexSrc.includes("splice(Math.min(2"));
  assert.ok(indexSrc.includes("assembleHomeFeedCards"));
  assert.ok(indexSrc.includes("See how your reps line up with your views — optional, ~4 minutes, no login."));
  assert.ok(indexSrc.includes("HOW IT WORKS"));
  assert.ok(indexSrc.includes("Why did they vote against what their own constituents want? Follow the money."));
  assert.ok(indexSrc.includes("Follow the money"));
  assert.ok(indexSrc.includes("Check the vote"));
  assert.ok(indexSrc.includes("See the throughline"));
  assert.ok(indexSrc.includes("See which PACs, companies, and industry groups funded a member of Congress before a bill came up."));
  assert.ok(indexSrc.includes("Match that funding against how they actually voted"));
  assert.ok(indexSrc.includes("Donation and vote, side by side on one receipt. You draw your own conclusion."));
  assert.ok(indexSrc.includes("Donation and vote, side by side — the newest congressional receipts, with your delegation first."));
  assert.ok(!indexSrc.includes("Money in"));
  assert.ok(!indexSrc.includes("Vote out"));
  assert.ok(!indexSrc.includes("You decide what it means"));
  assert.ok(!indexSrc.includes("Money in, votes out"));
  assert.ok(!indexSrc.includes("minmax(160px, 1fr)"));
  assert.ok(indexSrc.includes("grid-template-columns: repeat(3, minmax(0, 1fr))"));
  assert.ok(indexSrc.includes("@media (min-width: 768px)"));
  assert.ok(indexSrc.includes("ThroughlineStoryCard"));
  assert.ok(read("components/ThroughlineStoryCard.jsx").includes("officialParty(story.bioguideId, story.party)"));
  assert.ok(read("components/ThroughlineDetail.jsx").includes("formatAmountFull(profile?.total ?? donor.amount)"));
  assert.ok(read("components/ThroughlineDetail.jsx").includes("partyPlaceLabel(officialParty(story.bioguideId, story.party), story.state)"));
  assert.ok(read("components/ThroughlineStoryCard.jsx").includes("WebkitLineClamp: 2"));
  assert.ok(read("components/ThroughlineStoryCard.jsx").includes("display: \"-webkit-box\""));
  assert.ok(read("pages/throughline/[id].jsx").includes("applyPacAttribution"));
  assert.ok(!read("components/ThroughlineDetail.jsx").includes("No connected organization on file"));
  assert.ok(!read("components/ThroughlineStoryCard.jsx").includes("DonationLegend />"));
  assert.ok(!read("components/ThroughlineStoryCard.jsx").includes("No connected organization on file"));
  assert.ok(indexSrc.includes("DonationLegend"));
  assert.ok(!indexSrc.includes('pol.chamber === "senate"'));

  assert.ok(exploreSrc.includes("exploreSearchFromQuery"));
  assert.ok(exploreSrc.includes("router.query.q"));
  assert.ok(feedSrc.includes('destination: "/"'));
  assert.ok(!feedSrc.includes("LandingSequence"));
  assert.ok(!feedSrc.includes("landing_card_1"));
  assert.ok(notFoundSrc.includes("chamberLabel(p.chamber)"));
  assert.ok(!notFoundSrc.includes('p.chamber === "senate"'));

  const mp4Path = path.join(root, "public/videos/hero-walkup-v10.mp4");
  const webpPath = path.join(root, "public/videos/hero-walkup-v10.webp");
  assert.ok(fs.existsSync(mp4Path));
  assert.ok(fs.existsSync(webpPath));
  assert.ok(!fs.existsSync(path.join(root, "public/videos/hero-nascar-front-30fps.mp4")));
  assert.ok(!fs.existsSync(path.join(root, "public/videos/hero-nascar-front-30fps.webp")));
  assert.ok(!fs.existsSync(path.join(root, "public/videos/hero-nascar-front.webp")));
  assert.ok(!fs.existsSync(path.join(root, "public/videos/hero-nascar.webp")));
  const mp4 = fs.readFileSync(mp4Path);
  assert.ok(mp4.length > 350000 && mp4.length < 600000, `unexpected mp4 size ${mp4.length}`);
  assert.ok(mp4.includes(Buffer.from("ftyp")), "MP4 ftyp box missing");
  const moovAt = mp4.indexOf(Buffer.from("moov"));
  const mdatAt = mp4.indexOf(Buffer.from("mdat"));
  assert.ok(moovAt > 0 && mdatAt > 0 && moovAt < mdatAt, "MP4 is missing +faststart");
  const webp = fs.readFileSync(webpPath);
  assert.ok(webp.length > 800000 && webp.length < 1300000, `unexpected webp size ${webp.length}`);
  assert.strictEqual(webp.slice(0, 4).toString("ascii"), "RIFF");
  assert.strictEqual(webp.slice(8, 12).toString("ascii"), "WEBP");
  const animAt = webp.indexOf(Buffer.from("ANIM"));
  assert.ok(animAt > 0, "WebP ANIM chunk missing");
  const loopCount = webp.readUInt16LE(animAt + 8 + 4);
  assert.strictEqual(loopCount, 1, `expected play-once loop count 1, got ${loopCount}`);
  assert.ok(fs.existsSync(path.join(root, "public/images/hero-walkup-v10-poster.jpg")));
  assert.ok(fs.existsSync(path.join(root, "public/images/hero-nascar-wide.jpg")));

  console.log("landing tests passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
