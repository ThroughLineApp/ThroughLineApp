// node scripts/test-belief.js
// Scoring is pure. The save handler is called with a fake Supabase client.

const assert = require("assert");
const { blendDimension, scoreProfile, QUIZ_OUTWEIGHED_AT } = require("../lib/beliefScoring");
const { saveBeliefAnswer } = require("../lib/beliefSave");

function blendChecks() {
  assert.strictEqual(blendDimension({ quizScore: 80, deltas: [] }), 80);
  const blended = blendDimension({ quizScore: 80, deltas: [15] });
  assert.ok(blended > 80 && blended < 88, `expected a blend, got ${blended}`);
  const outweighed = blendDimension({
    quizScore: 80,
    deltas: Array(QUIZ_OUTWEIGHED_AT).fill(15),
  });
  assert.strictEqual(outweighed, 88);
  assert.strictEqual(blendDimension({ quizScore: null, deltas: [15] }), 88);
  assert.strictEqual(blendDimension({ quizScore: null, deltas: [] }), null);

  const scores = scoreProfile({
    quizScores: { economic: 20, healthcare: null },
    answersByDimension: { healthcare: Array(QUIZ_OUTWEIGHED_AT).fill(-15) },
  });
  assert.strictEqual(scores.economic, 20);
  assert.strictEqual(scores.healthcare, 13);
  assert.ok(scores.climate == null);
}

function fakeSupabase() {
  const calls = [];
  function resultFor(state) {
    calls.push({ ...state, filters: state.filters.slice() });
    if (state.table === "user_question_responses" && state.op === "upsert") {
      return { error: null };
    }
    if (state.table === "user_question_responses" && state.op === "select") {
      return {
        data: [{ response: "agree", questions: { dimension: "economic" } }],
        error: null,
      };
    }
    if (state.table === "quiz_results") {
      return { data: [{ quiz_level: 1, score_economic: 80 }], error: null };
    }
    if (state.table === "profiles" && state.op === "update") {
      return { data: [{ id: state.filters[0][1] }], error: null };
    }
    return { data: [], error: null };
  }

  return {
    calls,
    from(table) {
      const state = { table, op: "select", payload: null, opts: null, filters: [] };
      const api = {
        select() { return api; },
        eq(col, val) { state.filters.push([col, val]); return api; },
        order() { return api; },
        limit() { return api; },
        upsert(payload, opts) {
          state.op = "upsert";
          state.payload = payload;
          state.opts = opts;
          return Promise.resolve(resultFor(state));
        },
        update(payload) {
          state.op = "update";
          state.payload = payload;
          return api;
        },
        insert(payload) {
          state.op = "insert";
          state.payload = payload;
          return Promise.resolve(resultFor(state));
        },
        then(resolve, reject) {
          return Promise.resolve(resultFor(state)).then(resolve, reject);
        },
      };
      return api;
    },
  };
}

async function saveChecks() {
  const missing = await saveBeliefAnswer(fakeSupabase(), {
    questionId: "q1",
    response: "agree",
  });
  assert.strictEqual(missing.status, 401);

  const bad = await saveBeliefAnswer(fakeSupabase(), {
    userId: "session-user",
    questionId: "q1",
    response: "maybe",
  });
  assert.strictEqual(bad.status, 400);

  const supabase = fakeSupabase();
  const saved = await saveBeliefAnswer(supabase, {
    userId: "session-user",
    questionId: "q1",
    response: "agree",
    now: () => "2026-12-16T00:00:00.000Z",
  });
  assert.strictEqual(saved.status, 200);
  assert.strictEqual(saved.body.success, true);

  const upsert = supabase.calls.find((call) => call.op === "upsert");
  assert.ok(upsert, "expected an upsert");
  assert.strictEqual(upsert.table, "user_question_responses");
  assert.strictEqual(upsert.payload.user_id, "session-user");
  assert.strictEqual(upsert.payload.question_id, "q1");
  assert.strictEqual(upsert.payload.response, "agree");
  assert.deepStrictEqual(upsert.opts, { onConflict: "user_id,question_id" });
  assert.ok(!Object.prototype.hasOwnProperty.call(upsert.payload, "body_user_id"));

  const profile = supabase.calls.find((call) => call.table === "profiles" && call.op === "update");
  assert.ok(profile, "expected a profile score update");
  assert.strictEqual(profile.filters[0][1], "session-user");
  assert.notStrictEqual(profile.payload.score_economic, 80);
  assert.ok(profile.payload.score_economic > 70 && profile.payload.score_economic < 80);
}

async function main() {
  blendChecks();
  await saveChecks();
  console.log("belief tests passed");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
