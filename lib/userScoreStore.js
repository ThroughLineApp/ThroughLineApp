// Persist partial thumbprint scores for anonymous visitors and signed-in users.
// Anonymous answers live in localStorage. Signed-in answers also write the
// matching profiles.score_* column so the rest of the app can read them.

import { DIMENSION_ORDER } from "./thumbprintFraming";
import beliefScoring from "./beliefScoring";

const { userDimensionScores, columnFor } = beliefScoring;

export const SCORES_KEY = "throughline_user_scores";
export const PRIORITY_KEY = "throughline_issue_priority";
export const SCORES_EVENT = "throughline-scores-changed";

function canUseStorage() {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function emptyState() {
  return { scores: {}, answers: {}, updatedAt: {}, priority: [] };
}

export function readLocalScoreState() {
  if (!canUseStorage()) return emptyState();
  try {
    const raw = window.localStorage.getItem(SCORES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    const priorityRaw = window.localStorage.getItem(PRIORITY_KEY);
    const priority = priorityRaw ? JSON.parse(priorityRaw) : parsed.priority;
    return {
      scores: parsed.scores && typeof parsed.scores === "object" ? parsed.scores : {},
      answers: parsed.answers && typeof parsed.answers === "object" ? parsed.answers : {},
      updatedAt: parsed.updatedAt && typeof parsed.updatedAt === "object" ? parsed.updatedAt : {},
      priority: Array.isArray(priority) ? priority.filter((dim) => DIMENSION_ORDER.includes(dim)) : [],
    };
  } catch (_) {
    return emptyState();
  }
}

export function readLocalScores() {
  return readLocalScoreState().scores;
}

export function readIssuePriority() {
  return readLocalScoreState().priority;
}

function writeState(state) {
  if (!canUseStorage()) return;
  window.localStorage.setItem(SCORES_KEY, JSON.stringify({
    scores: state.scores,
    answers: state.answers,
    updatedAt: state.updatedAt,
    priority: state.priority,
  }));
  window.localStorage.setItem(PRIORITY_KEY, JSON.stringify(state.priority));
  window.dispatchEvent(new Event(SCORES_EVENT));
}

export function recordIssuePriority(dimension) {
  if (!DIMENSION_ORDER.includes(dimension)) return readIssuePriority();
  const state = readLocalScoreState();
  if (!state.priority.includes(dimension)) {
    state.priority = [...state.priority, dimension];
    writeState(state);
  }
  return state.priority;
}

export function saveLocalIssueScore(dimension, score, answerIndex = null) {
  if (!DIMENSION_ORDER.includes(dimension)) return readLocalScoreState();
  const n = Math.round(Number(score));
  if (!Number.isFinite(n)) return readLocalScoreState();
  const clamped = Math.max(0, Math.min(100, n));
  const state = readLocalScoreState();
  state.scores = { ...state.scores, [dimension]: clamped };
  state.updatedAt = { ...state.updatedAt, [dimension]: Date.now() };
  if (answerIndex != null) {
    state.answers = { ...state.answers, [dimension]: answerIndex };
  }
  if (!state.priority.includes(dimension)) {
    state.priority = [...state.priority, dimension];
  }
  writeState(state);
  return state;
}

export function mergeDisplayScores(profile, localScores) {
  const profileScores = userDimensionScores(profile) || {};
  const local = localScores && typeof localScores === "object" ? localScores : {};
  const profileCount = DIMENSION_ORDER.filter((dim) => profileScores[dim] != null).length;
  // A completed 12-issue profile is the signed-in source of truth.
  if (profileCount >= 12) return { ...profileScores };
  const merged = { ...profileScores };
  for (const dim of DIMENSION_ORDER) {
    if (local[dim] == null || local[dim] === "") continue;
    const n = Number(local[dim]);
    if (!Number.isFinite(n)) continue;
    merged[dim] = Math.max(0, Math.min(100, Math.round(n)));
  }
  return Object.keys(merged).length ? merged : null;
}

export async function persistIssueScore({ supabase, user, refreshProfile, dimension, score, answerIndex }) {
  const state = saveLocalIssueScore(dimension, score, answerIndex);
  if (!user?.id || !supabase) return { state, savedRemote: false };

  const column = columnFor(dimension);
  const { error } = await supabase
    .from("profiles")
    .update({ [column]: state.scores[dimension] })
    .eq("id", user.id);
  if (error) {
    console.log("profile score save:", error.message);
    return { state, savedRemote: false, error: error.message };
  }
  if (typeof refreshProfile === "function") {
    try { await refreshProfile(); } catch (_) {}
  }
  return { state, savedRemote: true };
}
