// node scripts/test-auth.js
// Auth decisions are pure. Profile writes are checked with a fake client.

const assert = require("assert");

if (!process.execArgv.includes("--disable-warning=MODULE_TYPELESS_PACKAGE_JSON")) {
  const { spawnSync } = require("child_process");
  const result = spawnSync(
    process.execPath,
    ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", __filename],
    { stdio: "inherit" }
  );
  process.exit(result.status ?? 1);
}

function assertNoQuizProgress(row) {
  for (const key of Object.keys(row || {})) {
    assert.ok(!key.startsWith("score_"), `quiz score leaked into write: ${key}`);
    assert.ok(key !== "quiz_level", "quiz_level leaked into write");
    assert.ok(key !== "quiz_result_id", "quiz_result_id leaked into write");
    assert.ok(key !== "quiz_completed", "quiz_completed leaked into write");
  }
}

function fakeProfiles({ existing = null, insertError = null, raced = null } = {}) {
  const calls = [];
  let reads = 0;
  return {
    calls,
    from() {
      const state = { op: "select", payload: null };
      const api = {
        select() { return api; },
        eq() { return api; },
        maybeSingle() {
          reads += 1;
          const data = reads === 1 ? existing : (raced || existing);
          calls.push({ op: "select", read: reads });
          return Promise.resolve({ data, error: null });
        },
        update(payload) {
          state.op = "update";
          state.payload = payload;
          calls.push({ op: "update", payload: { ...payload } });
          return api;
        },
        insert(payload) {
          state.op = "insert";
          state.payload = payload;
          calls.push({ op: "insert", payload: { ...payload } });
          return api;
        },
        single() {
          if (state.op === "insert") {
            if (insertError) return Promise.resolve({ data: null, error: insertError });
            return Promise.resolve({ data: { ...state.payload }, error: null });
          }
          if (state.op === "update") {
            return Promise.resolve({
              data: { ...(existing || {}), ...state.payload },
              error: null,
            });
          }
          return Promise.resolve({ data: existing, error: null });
        },
      };
      return api;
    },
  };
}

const returningUser = {
  id: "user-1",
  email: "ada@example.com",
  username: "ada",
  quiz_level: 2,
  quiz_result_id: "qr-9",
  quiz_completed: true,
  score_economic: 81,
  score_climate: 70,
  created_at: "2026-01-01T00:00:00.000Z",
};

async function profileChecks(auth) {
  const same = auth.planAuthProfileWrite(returningUser, {
    id: "user-1",
    email: "ada@example.com",
    user_metadata: { username: "someone_else" },
  });
  assert.strictEqual(same.action, "keep");
  assert.deepStrictEqual(same.row, {});
  assert.strictEqual(same.quizLevel, 2);
  assert.strictEqual(same.redirectTo, "/profile");
  assertNoQuizProgress(same.row);

  const emailChange = auth.planAuthProfileWrite(returningUser, {
    id: "user-1",
    email: "new@example.com",
    user_metadata: { username: "ada" },
  });
  assert.strictEqual(emailChange.action, "update");
  assert.deepStrictEqual(emailChange.row, { email: "new@example.com" });
  assert.strictEqual(emailChange.redirectTo, "/profile");
  assertNoQuizProgress(emailChange.row);

  const levelZero = auth.planAuthProfileWrite(
    { ...returningUser, quiz_level: 0, quiz_result_id: null, quiz_completed: false, score_economic: null },
    { id: "user-1", email: "ada@example.com" }
  );
  assert.strictEqual(levelZero.action, "keep");
  assert.strictEqual(levelZero.redirectTo, "/quiz");
  assert.ok(!Object.prototype.hasOwnProperty.call(levelZero.row, "quiz_level"));

  const levelOne = auth.planAuthProfileWrite(
    { id: "user-1", email: "ada@example.com", username: "ada", quiz_level: 1, score_voting: 40 },
    { id: "user-1", email: "ada@example.com" }
  );
  assert.strictEqual(levelOne.redirectTo, "/profile");
  assertNoQuizProgress(levelOne.row);

  const created = auth.planAuthProfileWrite(null, {
    id: "user-new",
    email: "new@example.com",
    user_metadata: { username: "newbie" },
  });
  assert.strictEqual(created.action, "insert");
  assert.strictEqual(created.row.quiz_level, 0);
  assert.strictEqual(created.redirectTo, "/quiz");
  assert.strictEqual(created.row.username, "newbie");
  assert.ok(!Object.prototype.hasOwnProperty.call(created.row, "score_economic"));
  assert.ok(!Object.prototype.hasOwnProperty.call(created.row, "quiz_result_id"));

  const missingName = auth.planAuthProfileWrite(
    { id: "user-1", email: "ada@example.com", username: null, quiz_level: 2, score_guns: 10 },
    { id: "user-1", email: "ada@example.com", user_metadata: { username: "ada" } }
  );
  assert.deepStrictEqual(missingName.row, { username: "ada" });
  assertNoQuizProgress(missingName.row);

  assert.strictEqual(auth.redirectAfterSignIn(null, { readFailed: true }), "/profile");
  assert.strictEqual(auth.redirectAfterSignIn({ quiz_level: 0 }), "/quiz");
  assert.strictEqual(auth.redirectAfterSignIn({ quiz_level: 1 }), "/profile");
  assert.strictEqual(auth.quizLevelOf({ quiz_level: null }), 0);

  const kept = fakeProfiles({ existing: returningUser });
  const keptResult = await auth.loadOrCreateProfile(kept, {
    id: "user-1",
    email: "ada@example.com",
  });
  assert.strictEqual(keptResult.redirectTo, "/profile");
  assert.strictEqual(keptResult.profile.quiz_level, 2);
  assert.strictEqual(keptResult.profile.score_economic, 81);
  assert.ok(!kept.calls.some((call) => call.op === "update" || call.op === "insert"));

  const patched = fakeProfiles({ existing: returningUser });
  const patchedResult = await auth.loadOrCreateProfile(patched, {
    id: "user-1",
    email: "fresh@example.com",
  });
  assert.strictEqual(patchedResult.redirectTo, "/profile");
  assert.strictEqual(patchedResult.profile.quiz_level, 2);
  const update = patched.calls.find((call) => call.op === "update");
  assert.ok(update, "expected an email update");
  assert.deepStrictEqual(update.payload, { email: "fresh@example.com" });
  assertNoQuizProgress(update.payload);

  const fresh = fakeProfiles({ existing: null });
  const freshResult = await auth.loadOrCreateProfile(fresh, {
    id: "user-new",
    email: "new@example.com",
    user_metadata: { username: "newbie" },
  });
  assert.strictEqual(freshResult.action, "insert");
  assert.strictEqual(freshResult.redirectTo, "/quiz");
  const insert = fresh.calls.find((call) => call.op === "insert");
  assert.strictEqual(insert.payload.quiz_level, 0);
  assert.strictEqual(insert.payload.id, "user-new");
  assert.ok(insert.payload.created_at);
  assert.ok(!Object.prototype.hasOwnProperty.call(insert.payload, "score_economic"));

  const racedClient = fakeProfiles({
    existing: null,
    insertError: { code: "23505", message: "duplicate" },
    raced: returningUser,
  });
  const racedResult = await auth.loadOrCreateProfile(racedClient, {
    id: "user-1",
    email: "ada@example.com",
  });
  assert.strictEqual(racedResult.profile.quiz_level, 2);
  assert.strictEqual(racedResult.redirectTo, "/profile");
  assert.ok(!racedClient.calls.some((call) => call.op === "update"));
}

function queryChecks(auth) {
  assert.strictEqual(auth.authIntentFromQuery({ signin: "1" }), "signin");
  assert.strictEqual(auth.authIntentFromQuery({ signin: "true" }), "signin");
  assert.strictEqual(auth.authIntentFromQuery({ signup: "true" }), "signup");
  assert.strictEqual(auth.authIntentFromQuery({ signup: "1" }), "signup");
  assert.strictEqual(auth.authIntentFromQuery({ signup: ["1"] }), "signup");
  assert.strictEqual(auth.authIntentFromQuery({ signin: "yes" }), null);
  assert.strictEqual(auth.authIntentFromQuery({}), null);
  assert.strictEqual(auth.authIntentFromQuery({ signin: "1", signup: "true" }), "signup");

  const opened = auth.shouldOpenAuthFromQuery({ query: { signin: "1", slug: "ada" }, signedIn: false });
  assert.deepStrictEqual(opened, { open: true, mode: "signin", strip: true });
  const skipped = auth.shouldOpenAuthFromQuery({ query: { signup: "true" }, signedIn: true });
  assert.deepStrictEqual(skipped, { open: false, mode: "signup", strip: true });
  const absent = auth.shouldOpenAuthFromQuery({ query: { page: "1" }, signedIn: false });
  assert.deepStrictEqual(absent, { open: false, mode: null, strip: false });

  assert.deepStrictEqual(
    auth.stripAuthQuery({ signin: "1", signup: "true", slug: "ada" }),
    { slug: "ada" }
  );
}

function recoveryChecks(auth) {
  const hash = auth.recoveryLinkFromLocation({
    hash: "#access_token=abc&refresh_token=def&type=recovery",
  });
  assert.strictEqual(hash.isRecovery, true);
  assert.strictEqual(auth.shouldShowPasswordReset({ link: hash }), true);
  assert.strictEqual(auth.shouldShowPasswordReset({ event: "PASSWORD_RECOVERY" }), true);

  const token = auth.recoveryLinkFromLocation({
    search: "?token_hash=hash&type=recovery",
  });
  assert.strictEqual(token.isRecovery, true);
  assert.strictEqual(token.tokenHash, "hash");

  const signup = auth.recoveryLinkFromLocation({
    hash: "#access_token=abc&type=signup",
  });
  assert.strictEqual(signup.isRecovery, false);

  const signedInOnly = auth.shouldShowPasswordReset({
    event: "SIGNED_IN",
    link: auth.recoveryLinkFromLocation({}),
    hinted: false,
  });
  assert.strictEqual(signedInOnly, false);
  assert.strictEqual(
    auth.shouldShowPasswordReset({ event: "INITIAL_SESSION", link: { isRecovery: false } }),
    false
  );
  assert.strictEqual(auth.shouldShowPasswordReset({ hinted: true }), true);
}

async function deferralChecks(auth) {
  const order = [];
  const returned = auth.scheduleOutsideAuthLock(() => {
    order.push("db");
  });
  order.push("return");
  assert.strictEqual(returned, undefined);
  assert.deepStrictEqual(order, ["return"]);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepStrictEqual(order, ["return", "db"]);
}

async function main() {
  const auth = await import("../lib/authFlow.js");
  await profileChecks(auth);
  queryChecks(auth);
  recoveryChecks(auth);
  await deferralChecks(auth);
  console.log("auth tests passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
