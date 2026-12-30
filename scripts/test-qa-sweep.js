"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

const { issueLabelFromEvent, issueKeysFromEvent, presentIssueKeys, donorIndustryLabel } = require("../lib/issueLabels");
const { donorDisplayName, masterTitleCaseDonorName } = require("../lib/donorDisplay");
const { partyPlaceLabel } = require("../lib/partyPlace");
const { formatDonorName } = require("../lib/donorDisplayNames");
const { correctDisplayName } = require("../lib/donorDisplayCheck");
const displayRows = require("../data/donorDisplayNames.json");
const displayMap = new Map();
for (const row of displayRows) {
  if (row.reviewed) displayMap.set(row.raw_name, row.display_name);
}
function titleCaseDonorName(name) {
  return formatDonorName(name, displayMap);
}
const { politicianPhotoUrl } = require("../lib/politicianPhoto");
const { SITE_URL } = require("../lib/siteUrl");

assert.ok(read("lib/mediaCatalog.js").includes("formatMediaPersonSubtitle"));
assert.ok(read("pages/media/person/[slug].jsx").includes("formatMediaPersonSubtitle"));
assert.strictEqual(issueLabelFromEvent({ issue_tags: ["healthcare"], dimension: null }), "Healthcare");
assert.strictEqual(issueLabelFromEvent({ issue_tags: [], dimension: null, donor_industry: null }), null);
assert.deepStrictEqual(issueKeysFromEvent({ issue_tags: ["criminal", "immigration", "tech"], dimension: null }), ["criminal", "immigration", "tech"]);
assert.deepStrictEqual(
  presentIssueKeys([
    { dimension: "education", issue_tags: [] },
    { dimension: "economic", issue_tags: [] },
    { dimension: null, issue_tags: ["criminal", "immigration", "tech"] },
  ]),
  ["economic", "criminal", "immigration", "education", "tech"]
);
assert.strictEqual(donorIndustryLabel("Unknown"), null);
assert.strictEqual(donorIndustryLabel("economic"), "Economic Policy");
assert.strictEqual(donorDisplayName({ donor_name: "C00042366", donor_pac_name: "DSCC" }), "DSCC");
assert.strictEqual(
  titleCaseDonorName("MARATHON PETROLEUM CORPORATION EMPLOYEES POLITICAL ACTION COMMITTEE (MPAC)"),
  "Marathon Petroleum Corporation Employees Political Action Committee (MPAC)"
);
assert.strictEqual(titleCaseDonorName("THE BOEING COMPANY PAC"), "The Boeing Company PAC");
assert.strictEqual(titleCaseDonorName("RTX CORPORATION PAC"), "RTX Corporation PAC");
assert.strictEqual(titleCaseDonorName("AMERICAN BANKERS ASSOCIATION PAC (BANKPAC)"), "American Bankers Association PAC (BANKPAC)");
assert.strictEqual(titleCaseDonorName("KOCH, INC. POLITICAL ACTION COMMITTEE (KOCHPAC)"), "Koch, Inc. Political Action Committee (KOCHPAC)");
assert.strictEqual(titleCaseDonorName("DEFEND AMERICAN JOBS"), "Defend American Jobs");
assert.strictEqual(
  titleCaseDonorName("NATIONAL RIFLE ASSOCIATION OF AMERICA POLITICAL VICTORY FUND"),
  "National Rifle Association of America Political Victory Fund"
);
assert.strictEqual(titleCaseDonorName("AIPAC"), "AIPAC");
assert.strictEqual(titleCaseDonorName("UAW V CAP"), "UAW V CAP");
assert.strictEqual(
  titleCaseDonorName("INDEPENDENT COMMUNITY BANKERS OF AMERICA POLITICAL ACTION COMMITTEE (ICBA PAC)"),
  "Independent Community Bankers of America Political Action Committee (ICBA PAC)"
);
assert.strictEqual(
  titleCaseDonorName("MORTGAGE BANKERS ASSOCIATION POLITICAL ACTION COMMITTEE (MORPAC)"),
  "Mortgage Bankers Association Political Action Committee (MORPAC)"
);
assert.strictEqual(
  titleCaseDonorName("AMERICAN AIRLINES INC. POLITICAL ACTION COMMITTEE (AAPAC)"),
  "American Airlines Inc. Political Action Committee (AAPAC)"
);
assert.strictEqual(
  titleCaseDonorName("AIR METHODS, LLC POLITICAL ACTION COMMITTEE (AMPAC)"),
  masterTitleCaseDonorName("AIR METHODS, LLC POLITICAL ACTION COMMITTEE (AMPAC)")
);
assert.strictEqual(titleCaseDonorName("USW WORKS"), masterTitleCaseDonorName("USW WORKS"));
assert.strictEqual(
  titleCaseDonorName("GENERAL DYNAMICS CORPORATION POLITICAL ACTION COMMITTEE (GENERAL DYNAMICS EMPLOYEE PAC)"),
  "General Dynamics Corporation Political Action Committee (General Dynamics Employee PAC)"
);
assert.strictEqual(
  titleCaseDonorName("FEDEX CORPORATION POLITICAL ACTION COMMITTEE"),
  masterTitleCaseDonorName("FEDEX CORPORATION POLITICAL ACTION COMMITTEE")
);
assert.strictEqual(
  titleCaseDonorName("JPMORGAN CHASE & CO. FEDERAL POLITICAL ACTION COMMITTEE"),
  masterTitleCaseDonorName("JPMORGAN CHASE & CO. FEDERAL POLITICAL ACTION COMMITTEE")
);
assert.strictEqual(
  titleCaseDonorName("MCKESSON CORPORATION EMPLOYEES POLITICAL FUND"),
  masterTitleCaseDonorName("MCKESSON CORPORATION EMPLOYEES POLITICAL FUND")
);
assert.strictEqual(titleCaseDonorName("II-VI INCORPORATED PAC"), masterTitleCaseDonorName("II-VI INCORPORATED PAC"));
assert.strictEqual(
  titleCaseDonorName("EBAY INC-COMMITTEE FOR RESPONSIBLE INTERNET COMMERCE, (EBAY PAC)"),
  masterTitleCaseDonorName("EBAY INC-COMMITTEE FOR RESPONSIBLE INTERNET COMMERCE, (EBAY PAC)")
);
// Names missing from the map use master's formatter.
assert.strictEqual(titleCaseDonorName("KOCH, INC."), "KOCH, INC.");
assert.strictEqual(titleCaseDonorName("SOME UNKNOWN DONOR NAME"), "SOME Unknown Donor NAME");
assert.strictEqual(titleCaseDonorName("DAVITA INC. POLITICAL ACTION COMMITTEE (DAPAC)"), "DaVita Inc. Political Action Committee (DaPAC)");
assert.strictEqual(
  titleCaseDonorName("DOORDASH, INC. POLITICAL ACTION COMMITTEE (DASHPAC)"),
  masterTitleCaseDonorName("DOORDASH, INC. POLITICAL ACTION COMMITTEE (DASHPAC)")
);
assert.strictEqual(
  titleCaseDonorName("COZEN O'CONNOR POLITICAL ACTION COMMITTEE"),
  masterTitleCaseDonorName("COZEN O'CONNOR POLITICAL ACTION COMMITTEE")
);
assert.strictEqual(
  titleCaseDonorName("PRICEWATERHOUSECOOPERS POLITICAL ACTION COMMITTEE I"),
  masterTitleCaseDonorName("PRICEWATERHOUSECOOPERS POLITICAL ACTION COMMITTEE I")
);
assert.ok(displayRows.some((row) => !row.reviewed && row.display_name !== masterTitleCaseDonorName(row.raw_name)));
assert.strictEqual(
  titleCaseDonorName(displayRows.find((row) => !row.reviewed).raw_name),
  masterTitleCaseDonorName(displayRows.find((row) => !row.reviewed).raw_name)
);
assert.strictEqual(correctDisplayName("Davita Inc."), "DaVita Inc.");
assert.ok(!read("lib/donorDisplay.js").includes("donorDisplayNames.json"));
assert.ok(!read("components/ThroughlineStoryCard.jsx").includes("donorDisplayNames"));
assert.strictEqual(partyPlaceLabel("R", "OH"), "Republican · OH");
assert.strictEqual(partyPlaceLabel("D", "TX"), "Democrat · TX");
assert.strictEqual(partyPlaceLabel("Independent", "VT"), "Independent · VT");
assert.strictEqual(partyPlaceLabel("I", "ME"), "Independent · ME");
assert.strictEqual(partyPlaceLabel("Libertarian", "AK"), "Libertarian · AK");
assert.strictEqual(partyPlaceLabel("Working Families", "NY"), "Working Families · NY");
const { officialParty } = require("../lib/officialParty");
assert.strictEqual(officialParty("S000033", "D"), "Independent");
assert.strictEqual(officialParty("K000383", "I"), "Independent");
assert.strictEqual(officialParty("M001242", "R"), "Republican");
assert.ok(politicianPhotoUrl({ wikipediaPhotoUrl: "https://example.com/a.jpg", bioguideId: "A000001" }).includes("example.com"));
assert.ok(politicianPhotoUrl({ bioguideId: "A000001" }).includes("bioguide.congress.gov"));
assert.strictEqual(SITE_URL, "https://throughlinenews.org");

const explore = read("pages/explore.jsx");
assert.ok(explore.includes("No donation data"));
assert.ok(!explore.includes("Donation data loading"));
assert.ok(explore.includes("WebkitLineClamp:2"));
assert.ok(explore.includes("tl-filter-row"));
assert.ok(explore.includes("tl-state-select"));
assert.ok(!explore.includes("width:90"));
assert.ok(read("styles/globals.css").includes(".tl-state-select"));
assert.ok(read("styles/globals.css").includes("width: max-content"));

const mediaExplore = read("components/media/MediaExplore.jsx");
assert.ok(mediaExplore.includes("tl-filter-row"));
assert.ok(mediaExplore.includes("Mainstream"));

const profile = read("pages/politician/[slug].jsx");
assert.ok(!profile.includes("journalist view"));
assert.ok(!profile.includes("Coming in Phase 4"));
assert.ok(!profile.includes("Coming when Census"));
assert.ok(!profile.includes("Narrative analysis for this donation-vote match is being generated"));
assert.ok(profile.includes('id: "voting"'));
assert.ok(!profile.includes('id: "district"'));
assert.ok(profile.includes("presentIssueKeys"));
assert.ok(profile.includes("issueKeysFromEvent"));
assert.ok(profile.includes("tl-match-pager"));
assert.ok(profile.includes("of {filtered.length}"));
assert.ok(!profile.includes("issueChips.slice(0, 20)"));
assert.ok(!profile.includes("e.dimension === filter"));

const nav = read("components/Nav.jsx");
assert.ok(nav.includes('{ label: "Profile", href: "/profile" }'));
assert.ok(nav.includes("drawerOpen ? 470 : 400"));

const call = read("pages/call.jsx");
assert.ok(call.includes("tl-call-zip-row"));

const alerts = read("pages/alerts.jsx");
assert.ok(alerts.includes("donor_pac_name"));
assert.ok(alerts.includes("wikipedia_photo_url"));
assert.ok(!alerts.includes("theunitedstates.io"));

const shell = read("components/media/ProfileShell.jsx");
assert.ok(shell.includes("listedModelSentence"));

const sitemap = read("pages/sitemap.xml.js");
assert.ok(sitemap.includes("/media/person/"));
assert.ok(sitemap.includes("/media/show/"));
assert.ok(!sitemap.includes("throughline.app"));

const robots = read("public/robots.txt");
assert.ok(robots.includes("Sitemap: https://throughlinenews.org/sitemap.xml"));

const events = read("pages/events.jsx");
assert.ok(!events.includes("📅"));

const index = read("pages/index.jsx");
assert.ok(index.includes("requestIdleCallback"));
assert.ok(!index.includes("if (authLoading) return;"));

console.log("qa sweep checks passed");
