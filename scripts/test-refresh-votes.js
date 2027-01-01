// node scripts/test-refresh-votes.js
// Pairing, Yea/Nay, dedupe, and the May 1 2026 floor. No database and no network.

const assert = require("assert");
const {
  VOTE_FLOOR,
  floorRefreshSince,
  lookbackDate,
  VOTE_LOOKBACK_DAYS,
  houseVoteId,
  rememberImportedRollCall,
  houseListPageState,
  houseVotesFromList,
  normalizeHowVoted,
  realPacName,
  collapseDonorRows,
  topDonorsByPolitician,
  pairVotesWithDonors,
  dedupeEventRows,
  selectRollCalls,
  billFields,
  yearForSession,
  sessionsToScan,
  parseSenateMembers,
  parseHouseClerkMembers,
  parseHouseClerkMeta,
  legislativeDate,
  legislationCodeOnly,
  chooseHouseVoteTitle,
  chooseCardShortTitle,
  billRecordShortTitle,
  senatorMatch,
  congressFromVoteDate,
  TAG_RESERVE_MS,
  billSamplesFromRolls,
  fillMissingRollBills,
  servedOn,
} = require("../lib/refreshVotes");

function donors() {
  return topDonorsByPolitician([
    {
      politician_id: "p1",
      pac_id: "c00000001",
      pac_name: "  Service Employees PAC  ",
      total_amount: 20000,
      latest_date: "2024-10-22",
      dimension: "education",
    },
    {
      politician_id: "p1",
      pac_id: "C00000001",
      pac_name: "C00000001",
      total_amount: 5000,
      latest_date: "2024-01-01",
      dimension: "education",
    },
    {
      politician_id: "p1",
      pac_id: "C00000002",
      pac_name: "C00000002",
      total_amount: 9000,
      latest_date: "2024-08-01",
    },
    {
      politician_id: "p1",
      pac_id: "C00000003",
      pac_name: "Housing Action PAC",
      total_amount: 15000,
      latest_date: "2024-09-30",
      dimension: "housing",
    },
  ], 10);
}

function vote(overrides) {
  return {
    politician_id: "p1",
    vote_position: "Yea",
    voted_at: "2026-05-12T18:00:00Z",
    bill_title: "On Passage",
    source_url: "https://www.congress.gov/votes/house/119/2/180",
    congress: 119,
    legislation: "HR 7567",
    source_votes: "congress.gov",
    ...overrides,
  };
}

function floorChecks() {
  assert.strictEqual(VOTE_FLOOR, "2026-05-01");
  const may = floorRefreshSince(null, null);
  assert.strictEqual(may.toISOString(), "2026-05-01T00:00:00.000Z");
  assert.strictEqual(
    floorRefreshSince(null, new Date("2021-06-30T00:00:00Z")).toISOString(),
    "2026-05-01T00:00:00.000Z",
  );
  assert.strictEqual(
    floorRefreshSince(null, "2026-04-30").toISOString(),
    "2026-05-01T00:00:00.000Z",
  );
  assert.strictEqual(
    floorRefreshSince(null, new Date("2026-06-02T00:00:00Z")).toISOString(),
    "2026-06-02T00:00:00.000Z",
  );
  assert.strictEqual(
    floorRefreshSince(new Date("2026-01-15T00:00:00Z"), new Date("2026-08-01T00:00:00Z")).toISOString(),
    "2026-05-01T00:00:00.000Z",
  );
  assert.strictEqual(
    floorRefreshSince(new Date("2026-07-04T00:00:00Z"), null).toISOString(),
    "2026-07-04T00:00:00.000Z",
  );
}

function pairingChecks() {
  assert.strictEqual(normalizeHowVoted("Aye"), "Yea");
  assert.strictEqual(normalizeHowVoted("No"), "Nay");
  assert.strictEqual(normalizeHowVoted("Present"), null);
  assert.strictEqual(normalizeHowVoted("Not Voting"), null);
  assert.strictEqual(realPacName("C00000002"), null);
  assert.strictEqual(realPacName("Service Employees PAC"), "Service Employees PAC");

  const collapsed = collapseDonorRows([
    { politician_id: "p1", pac_id: "c00000001", pac_name: "C00000001", total_amount: 1000, latest_date: "2024-01-01" },
    { politician_id: "p1", pac_id: "C00000001", pac_name: "Real Committee", total_amount: 4000, latest_date: "2024-10-22" },
  ]);
  assert.strictEqual(collapsed.length, 1);
  assert.strictEqual(collapsed[0].pac_name, "Real Committee");
  assert.strictEqual(collapsed[0].total_amount, 4000);
  assert.strictEqual(collapsed[0].latest_date, "2024-10-22");

  const indexed = donors();
  const events = pairVotesWithDonors([
    vote({ vote_position: "Yea" }),
    vote({ vote_position: "Nay", source_url: "https://www.congress.gov/votes/house/119/2/181", legislation: "S 4465" }),
    vote({ vote_position: "Present", source_url: "https://www.congress.gov/votes/house/119/2/182" }),
    vote({ vote_position: "Not Voting", source_url: "https://www.congress.gov/votes/house/119/2/183" }),
    vote({ politician_id: "nobody", vote_position: "Yea", source_url: "https://www.congress.gov/votes/house/119/2/184" }),
  ], indexed);

  const yea = events.filter((row) => row.how_voted === "Yea" && row.source_url.endsWith("/180"));
  const nay = events.filter((row) => row.how_voted === "Nay");
  assert.strictEqual(yea.length, 3);
  assert.strictEqual(nay.length, 3);
  assert.ok(events.every((row) => row.how_voted === "Yea" || row.how_voted === "Nay"));

  const named = yea.find((row) => row.donor_name === "C00000001");
  assert.ok(named);
  assert.strictEqual(named.donor_pac_name, "Service Employees PAC");
  assert.strictEqual(named.donor_name, "C00000001");
  assert.strictEqual(named.donation_amount, 20000);
  assert.strictEqual(named.donation_date, "2024-10-22");
  assert.strictEqual(named.vote_date, "2026-05-12");
  assert.strictEqual(named.dimension, "education");
  assert.strictEqual(named.bill_id, "HR 7567");
  assert.strictEqual(named.bill_link, "https://www.congress.gov/bill/119th-congress/house-bill/7567");
  assert.deepStrictEqual(named.issue_tags, []);
  const tagged = pairVotesWithDonors([
    vote({ issue_tags: ["healthcare", "climate"] }),
  ], indexed);
  assert.deepStrictEqual(tagged[0].issue_tags, ["healthcare", "climate"]);
  assert.ok(named.days_between > 0);

  const raw = yea.find((row) => row.donor_name === "C00000002");
  assert.strictEqual(raw.donor_pac_name, null);
  assert.notStrictEqual(raw.donor_pac_name, raw.donor_name);

  const again = dedupeEventRows(events.concat(events));
  assert.strictEqual(again.length, events.length);
  const keys = new Set(again.map((row) => `${row.politician_id}|${row.donor_name}|${row.source_url}`));
  assert.strictEqual(keys.size, again.length);

  const top = topDonorsByPolitician([
    { politician_id: "p1", pac_id: "C00000011", pac_name: "Small PAC", total_amount: 10, latest_date: "2024-01-01" },
    { politician_id: "p1", pac_id: "C00000012", pac_name: "Big PAC", total_amount: 99, latest_date: "2024-02-01" },
  ], 1);
  assert.strictEqual(top.get("p1").length, 1);
  assert.strictEqual(top.get("p1")[0].pac_name, "Big PAC");
  const classifiedFirst = topDonorsByPolitician([
    { politician_id: "p1", pac_id: "C00000021", pac_name: "Leadership PAC", total_amount: 9000, latest_date: "2024-03-01" },
    { politician_id: "p1", pac_id: "C00000022", pac_name: "Nurses PAC", total_amount: 1000, latest_date: "2024-01-01", dimension: "healthcare" },
  ], 1);
  assert.strictEqual(classifiedFirst.get("p1")[0].pac_name, "Nurses PAC");
}

function queueChecks() {
  const may1 = new Date("2026-05-01T00:00:00Z");
  const may2 = new Date("2026-05-02T00:00:00Z");
  const may3 = new Date("2026-05-03T00:00:00Z");
  const { selected, moreRemaining } = selectRollCalls([
    { id: "h-later", chamber: "house", date: may3, number: 3 },
    { id: "s-old", chamber: "senate", date: may1, number: 1 },
    { id: "h-mid", chamber: "house", date: may2, number: 2 },
  ], { maxHouse: 1, maxSenate: 4 });
  assert.deepStrictEqual(selected.map((vote) => vote.id), ["s-old", "h-mid"]);
  assert.strictEqual(moreRemaining, true);

  const seen = new Set(["s-old"]);
  const second = selectRollCalls([
    { id: "s-old", chamber: "senate", date: may1, number: 1 },
    { id: "h-mid", chamber: "house", date: may2, number: 2 },
  ], { maxHouse: 8, maxSenate: 4, seenIds: seen });
  assert.deepStrictEqual(second.selected.map((vote) => vote.id), ["h-mid"]);
  assert.strictEqual(second.moreRemaining, false);
}

function identityChecks() {
  const xml = `<member><last_name>Graham</last_name><state>SC</state><vote_cast>Yea</vote_cast><lis_member_id>S441</lis_member_id></member>`;
  const parsed = parseSenateMembers(xml);
  assert.strictEqual(parsed.members[0].lis, "S441");
  assert.ok(!parsed.members[0].lastName);
  const clerk = parseHouseClerkMembers('<recorded-vote><legislator name-id="T000493" state="OK">Tedford</legislator><vote>Yea</vote></recorded-vote>');
  assert.strictEqual(clerk[0].bioguide, "T000493");
  const evening = legislativeDate("2026-12-11T01:15:00.000Z");
  assert.strictEqual(evening, "2026-12-10");
  assert.strictEqual(legislativeDate("10-Dec-2026"), "2026-12-10");
  const clerkMeta = parseHouseClerkMeta("<vote-metadata><action-date>10-Dec-2026</action-date><legis-num>H R 6504</legis-num><vote-question>On Passage</vote-question></vote-metadata><recorded-vote><legislator name-id=\"T000493\">Tedford</legislator><vote>Yea</vote></recorded-vote>");
  assert.strictEqual(clerkMeta.actionDate, "2026-12-10");
  assert.strictEqual(clerkMeta.question, "On Passage");
  assert.strictEqual(legislationCodeOnly("HR 6504"), true);
  assert.strictEqual(legislationCodeOnly("To amend the Internal Revenue Code"), false);
  assert.strictEqual(congressFromVoteDate("2026-12-21"), 119);
  assert.strictEqual(TAG_RESERVE_MS, 15000);
  const { canonicalBillKey } = require("../lib/billTags");
  assert.strictEqual(canonicalBillKey({ congress: 119, legislation: "H R 6504" }), "119:hr:6504");
  const roll383 = chooseHouseVoteTitle({
    clerkDescription: "Haiti Economic Lift Program Extension Act",
    voteDate: "2026-12-21",
    currentTitle: "Texas wildfire relief",
    titles: [
      { title: "Haiti Economic Lift Program Extension Act", titleType: "Short Title as Passed House", updateDate: "2026-12-21T16:41:00Z" },
      { title: "Texas wildfire relief", titleType: "Display Title", updateDate: "2026-12-28T12:00:00Z" },
    ],
  });
  assert.strictEqual(roll383, "Haiti Economic Lift Program Extension Act");
  const datedOnly = chooseHouseVoteTitle({
    clerkDescription: "",
    voteDate: "2026-12-21",
    currentTitle: "Texas wildfire relief",
    titles: [
      { title: "Haiti Economic Lift Program Extension Act", titleType: "Short Title as Passed House", updateDate: "2026-12-21T16:41:00Z" },
      { title: "Texas wildfire relief", titleType: "Display Title", updateDate: "2026-12-28T12:00:00Z" },
    ],
  });
  assert.strictEqual(datedOnly, "Haiti Economic Lift Program Extension Act");
  const roll383Short = chooseCardShortTitle({
    clerkDescription: "Haiti Economic Lift Program Extension Act",
    voteDate: "2026-12-21",
    currentTitle: "Texas wildfire relief",
    currentShortTitle: "Texas wildfire relief",
    billId: "HR 6504",
    titles: [
      { title: "Haiti Economic Lift Program Extension Act", titleType: "Short Title as Passed House", updateDate: "2026-12-21T16:41:00Z" },
      { title: "Texas wildfire relief", titleType: "Display Title", updateDate: "2026-12-28T12:00:00Z" },
    ],
  });
  assert.strictEqual(roll383Short, "Haiti Economic Lift Program Extension Act");
  const datedShort = chooseCardShortTitle({
    clerkDescription: "",
    voteDate: "2026-12-21",
    currentTitle: "Texas wildfire relief",
    billId: "HR 6504",
    titles: [
      { title: "Haiti Economic Lift Program Extension Act", titleType: "Short Title as Passed House", updateDate: "2026-12-21T16:41:00Z" },
      { title: "Texas wildfire relief", titleType: "Short Title", updateDate: "2026-12-28T12:00:00Z" },
    ],
  });
  assert.strictEqual(datedShort, "Haiti Economic Lift Program Extension Act");
  const clerkShort = chooseCardShortTitle({
    clerkDescription: "Terrorism Risk Insurance Program Reauthorization Act",
    voteDate: "2026-12-08",
    currentTitle: "Terrorism Risk Insurance Program Reauthorization Act of 2026",
    billId: "S 4395",
    titles: [
      { title: "Terrorism Risk Insurance Program Reauthorization Act of 2026", titleType: "Short Title(s) as Passed Senate", updateDate: "2026-09-29" },
    ],
  });
  assert.strictEqual(clerkShort, "Terrorism Risk Insurance Program Reauthorization Act");
  assert.ok(clerkShort.length <= 90);
  assert.ok(!clerkShort.includes("…"));
  assert.strictEqual(billRecordShortTitle({
    currentTitle: "Major Richard Star Take Care of America’s Veterans Act",
    billId: "HR 9237",
    titles: [
      { title: "Major Richard Star Take Care of America’s Veterans Act", titleType: "Short Titles from ENR (Enrolled) bill text", updateDate: "2026-12-22" },
      { title: "VITAL Act of 2026", titleType: "Short Titles for portions of this bill from ENR (Enrolled) bill text", updateDate: "2026-12-22" },
      { title: "Veterans Infrastructure and Transformation Act of 2026", titleType: "Short Titles for portions of this bill from ENR (Enrolled) bill text", updateDate: "2026-12-22" },
    ],
  }), "Major Richard Star Take Care of America’s Veterans Act");
  const indexes = {
    byLis: new Map([["S441", { id: "darline", bioguide_id: "G000608", lis_id: "S441", served_from: "2026-07-14", service_terms: [{ chamber: "Senate", start: "2026-07-14", end: "2027-01-03" }] }]]),
    byBioguide: new Map(),
  };
  const matched = senatorMatch(indexes, { lis: "S441", lastName: "Graham", state: "SC" }, "2026-12-20");
  assert.strictEqual(matched.bioguide_id, "G000608");
  assert.strictEqual(senatorMatch(indexes, { lastName: "Graham", state: "SC" }, "2026-12-20"), null);
  assert.strictEqual(servedOn({ served_from: "2026-07-14", served_until: "2027-01-03" }, "2026-07-01", "senate"), false);
  assert.strictEqual(servedOn({ is_current: true, served_from: "2026-07-14", served_until: "2027-01-03" }, "2027-01-04", "senate"), true);
  assert.strictEqual(servedOn({
    is_current: true,
    service_terms: [
      { chamber: "House", start: "2025-01-03", end: "2026-11-27" },
      { chamber: "Senate", start: "2026-11-30", end: "2027-01-03" },
    ],
  }, "2026-12-02", "house"), false);
  const sessions = sessionsToScan(new Date("2027-01-04T00:00:00Z"), new Date("2027-01-10T00:00:00Z"));
  assert.deepStrictEqual(sessions, [{ congress: 120, session: 1 }]);
}

function calendarChecks() {
  assert.strictEqual(yearForSession(119, 1), 2025);
  assert.strictEqual(yearForSession(119, 2), 2026);
  const sessions = sessionsToScan(
    new Date("2026-05-01T00:00:00Z"),
    new Date("2026-12-17T00:00:00Z"),
  );
  assert.deepStrictEqual(sessions, [{ congress: 119, session: 2 }]);
  const link = billFields({
    congress: 119,
    legislation: "S 12",
    sourceUrl: "https://www.senate.gov/example.xml",
  });
  assert.strictEqual(link.bill_id, "S 12");
  assert.strictEqual(link.bill_link, "https://www.congress.gov/bill/119th-congress/senate-bill/12");
  const dotted = billFields({
    congress: 119,
    legislation: "H.R. 7567",
    sourceUrl: "https://www.congress.gov/votes/house/119/2/1",
  });
  assert.strictEqual(dotted.bill_id, "HR 7567");
  assert.strictEqual(dotted.bill_link, "https://www.congress.gov/bill/119th-congress/house-bill/7567");
  const spaced = billFields({
    congress: 119,
    legislation: "H R 7567",
    sourceUrl: "https://www.senate.gov/legislative/LIS/roll_call_votes/vote1192/vote_119_2_00180.xml",
  });
  assert.strictEqual(spaced.bill_id, "HR 7567");
  assert.strictEqual(spaced.bill_link, "https://www.congress.gov/bill/119th-congress/house-bill/7567");
  const wrongChamber = billFields({
    congress: 119,
    legislation: "S 4465",
    sourceUrl: "https://www.congress.gov/bill/119th-congress/house-bill/S 4465",
  });
  assert.strictEqual(wrongChamber.bill_link, "https://www.congress.gov/bill/119th-congress/senate-bill/4465");
}

function lookbackChecks() {
  assert.strictEqual(VOTE_LOOKBACK_DAYS, 14);
  assert.strictEqual(
    lookbackDate(new Date("2026-06-16T00:00:00Z")).toISOString(),
    "2026-06-02T00:00:00.000Z",
  );
  assert.strictEqual(
    floorRefreshSince(null, lookbackDate(new Date("2026-06-16T00:00:00Z"))).toISOString(),
    "2026-06-02T00:00:00.000Z",
  );
  assert.strictEqual(
    floorRefreshSince(new Date("2026-07-04T00:00:00Z"), lookbackDate(new Date("2026-08-01T00:00:00Z"))).toISOString(),
    "2026-07-04T00:00:00.000Z",
  );

  const seen = new Set();
  rememberImportedRollCall(seen, "RH1190373");
  const houseId = houseVoteId(119, 2, 373);
  assert.strictEqual(houseId, "congressgov-house-119-2-373");
  assert.ok(seen.has(houseId), "a Voteview House ID must mark the Congress.gov roll call as imported");
  const skipped = selectRollCalls([
    { id: houseId, chamber: "house", date: new Date("2026-06-10T00:00:00Z"), number: 373 },
    { id: houseVoteId(119, 2, 374), chamber: "house", date: new Date("2026-06-11T00:00:00Z"), number: 374 },
  ], { maxHouse: 8, maxSenate: 4, seenIds: seen });
  assert.deepStrictEqual(skipped.selected.map((vote) => vote.number), [374]);

  const page1 = houseVotesFromList({
    houseRollCallVotes: Array.from({ length: 250 }, (_, index) => ({
      congress: 119,
      sessionNumber: 2,
      rollCallNumber: index + 1,
      startDate: "2026-05-02",
    })),
  });
  assert.strictEqual(page1.length, 250);
  assert.deepStrictEqual(houseListPageState(page1.length, 0), { hitPageCap: false, done: false });
  assert.deepStrictEqual(houseListPageState(11, 1), { hitPageCap: false, done: true });
  assert.deepStrictEqual(houseListPageState(250, 15), { hitPageCap: true, done: true });
}

async function billCatchupChecks() {
  // 230 rolls, each one vote. A fixed window of the latest 200 event rows, or
  // the 14-day refresh lookback, would never reach the oldest rolls.
  const rolls = [];
  for (let i = 0; i < 230; i += 1) {
    const day = new Date(Date.UTC(2026, 4, 1 + i));
    rolls.push({
      govtrack_vote_id: `congressgov-house-119-2-${i + 1}`,
      vote_date: day.toISOString().slice(0, 10),
      source_url: `https://www.congress.gov/votes/house/119/2/${i + 1}`,
      bill_id: i === 0 ? "HRES 1300" : i === 229 ? "HR 6504" : `HR ${1000 + i}`,
      bill_link: null,
      bill_name: "Vote",
    });
  }
  rolls.push({ govtrack_vote_id: "senate-lis-119-2-1", vote_date: "2026-06-01", source_url: "x", bill_id: "PN100", bill_link: null, bill_name: "Confirmation" });
  rolls.push({ govtrack_vote_id: "dup", vote_date: "2026-12-21", source_url: "y", bill_id: "HR 6504", bill_link: null, bill_name: "Haiti" });
  const samples = billSamplesFromRolls(rolls);
  const ids = samples.map((sample) => sample.bill_id);
  assert.strictEqual(samples.length, 230);
  assert.ok(ids.includes("HRES 1300"), "oldest roll is included");
  assert.ok(ids.includes("HR 6504"), "newest roll is included");
  assert.ok(!ids.includes("PN100"), "nominations are not bills");
  assert.strictEqual(ids.filter((id) => id === "HR 6504").length, 1);

  // A roll without a stored bill is resolved from that vote date's events and saved on the roll.
  const updates = [];
  const fake = {
    from(table) {
      const state = { table, filters: {} };
      const chain = {
        select() { return chain; },
        eq(column, value) { state.filters[column] = value; return chain; },
        order() { return chain; },
        range() { return chain; },
        update(values) { state.values = values; return chain; },
        then(resolve) {
          if (state.values) {
            updates.push({ id: state.filters.govtrack_vote_id, ...state.values });
            return Promise.resolve({ error: null }).then(resolve);
          }
          const rows = state.filters.vote_date === "2026-05-20"
            ? [{ source_url: "https://www.congress.gov/votes/house/119/2/290", bill_id: "HRES 1300", bill_link: null, bill_name: "On Agreeing to the Resolution" }]
            : [];
          return Promise.resolve({ data: rows, error: null }).then(resolve);
        },
      };
      return chain;
    },
  };
  const pending = [{ govtrack_vote_id: "congressgov-house-119-2-290", vote_date: "2026-05-20", source_url: "https://www.congress.gov/votes/house/119/2/290", bill_id: null }];
  const filled = await fillMissingRollBills(fake, pending, () => {});
  assert.strictEqual(filled, 1);
  assert.strictEqual(pending[0].bill_id, "HRES 1300");
  assert.deepStrictEqual(updates.map((row) => row.id), ["congressgov-house-119-2-290"]);
  assert.deepStrictEqual(billSamplesFromRolls(pending).map((sample) => sample.bill_id), ["HRES 1300"]);
}

floorChecks();
pairingChecks();
queueChecks();
identityChecks();
calendarChecks();
lookbackChecks();
billCatchupChecks().then(() => {
  console.log("refresh vote tests passed");
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
