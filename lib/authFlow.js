// Pure auth helpers shared by sign-in, email confirmation, and the reset page.
// No Supabase client here, so the decisions can be tested without a database.

export const QUIZ_PROGRESS_KEYS = [
  "quiz_level",
  "quiz_result_id",
  "quiz_completed",
  "score_economic",
  "score_healthcare",
  "score_climate",
  "score_criminal",
  "score_immigration",
  "score_foreign",
  "score_education",
  "score_freedom",
  "score_guns",
  "score_housing",
  "score_tech",
  "score_voting",
];

function asList(value) {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value];
}

function first(value) {
  const list = asList(value);
  return list.length ? list[0] : null;
}

function isAffirmative(value) {
  return asList(value).some((item) => {
    const text = String(item).trim().toLowerCase();
    return text === "1" || text === "true";
  });
}

export function quizLevelOf(profile) {
  if (!profile || profile.quiz_level == null || profile.quiz_level === "") return 0;
  const level = Number(profile.quiz_level);
  return Number.isFinite(level) ? level : 0;
}

// Quiz is only for someone who has not completed one. A failed read must not
// send a returning user back through /quiz.
export function redirectAfterSignIn(profile, { readFailed = false } = {}) {
  if (readFailed || !profile) return "/profile";
  return quizLevelOf(profile) > 0 ? "/profile" : "/quiz";
}

export function omitQuizProgress(row) {
  const next = {};
  for (const [key, value] of Object.entries(row || {})) {
    if (QUIZ_PROGRESS_KEYS.includes(key)) continue;
    if (key.startsWith("score_")) continue;
    next[key] = value;
  }
  return next;
}

function identityUsername(user, username) {
  if (typeof username === "string" && username.trim()) return username.trim();
  const meta = user?.user_metadata?.username;
  if (typeof meta === "string" && meta.trim()) return meta.trim();
  return null;
}

/**
 * Decide the profile write for sign-in or email confirmation.
 * quiz_level: 0 is only present when inserting a row that does not exist.
 * Updates never include quiz level, quiz ids, or score columns.
 */
export function planAuthProfileWrite(existing, user, { username } = {}) {
  const resolvedUsername = identityUsername(user, username);

  if (!existing) {
    return {
      action: "insert",
      row: {
        id: user.id,
        email: user.email ?? null,
        username: resolvedUsername,
        quiz_level: 0,
        zip_code: null,
        followed_politicians: [],
        followed_issues: [],
      },
      quizLevel: 0,
      redirectTo: "/quiz",
    };
  }

  const patch = {};
  if (user?.email && existing.email !== user.email) patch.email = user.email;
  if (resolvedUsername && !existing.username) patch.username = resolvedUsername;

  const safePatch = omitQuizProgress(patch);
  delete safePatch.id;
  delete safePatch.created_at;

  const quizLevel = quizLevelOf(existing);
  return {
    action: Object.keys(safePatch).length ? "update" : "keep",
    row: safePatch,
    quizLevel,
    redirectTo: quizLevel > 0 ? "/profile" : "/quiz",
  };
}

export async function loadOrCreateProfile(supabase, user, options = {}) {
  const { data: existing, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw error;

  const plan = planAuthProfileWrite(existing, user, options);

  if (plan.action === "keep") {
    return { profile: existing, ...plan };
  }

  if (plan.action === "update") {
    const { data, error: updateError } = await supabase
      .from("profiles")
      .update(plan.row)
      .eq("id", user.id)
      .select("*")
      .single();
    if (updateError) throw updateError;
    const profile = data || { ...existing, ...plan.row };
    return {
      profile,
      action: "update",
      row: plan.row,
      quizLevel: quizLevelOf(profile),
      redirectTo: redirectAfterSignIn(profile),
    };
  }

  const row = {
    ...plan.row,
    created_at: new Date().toISOString(),
  };
  const { data, error: insertError } = await supabase
    .from("profiles")
    .insert(row)
    .select("*")
    .single();

  if (insertError?.code === "23505") {
    const { data: raced, error: raceError } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();
    if (raceError) throw raceError;
    const racedPlan = planAuthProfileWrite(raced, user, options);
    return { profile: raced, ...racedPlan };
  }
  if (insertError) throw insertError;

  const profile = data || row;
  return {
    profile,
    action: "insert",
    row,
    quizLevel: quizLevelOf(profile),
    redirectTo: redirectAfterSignIn(profile),
  };
}

/**
 * Run work after onAuthStateChange returns.
 * Supabase holds an exclusive auth lock until the callback finishes. Returning
 * a promise from the callback keeps that lock, so setSession() never resolves
 * and username sign-in stays on "SIGNING IN…". This helper always returns
 * undefined and runs the task on a later turn.
 */
export function scheduleOutsideAuthLock(task) {
  setTimeout(() => {
    Promise.resolve()
      .then(task)
      .catch((err) => {
        console.error("Deferred auth task failed:", err);
      });
  }, 0);
}

export function authIntentFromQuery(query) {
  if (!query) return null;
  if (isAffirmative(query.signup)) return "signup";
  if (isAffirmative(query.signin)) return "signin";
  return null;
}

export function stripAuthQuery(query) {
  const next = { ...(query || {}) };
  delete next.signin;
  delete next.signup;
  return next;
}

export function shouldOpenAuthFromQuery({ query, signedIn = false } = {}) {
  const mode = authIntentFromQuery(query);
  if (!mode) return { open: false, mode: null, strip: false };
  return { open: !signedIn, mode, strip: true };
}

export function recoveryLinkFromLocation({ hash = "", search = "", query = {} } = {}) {
  const hashParams = new URLSearchParams(String(hash).replace(/^#/, ""));
  const searchParams = new URLSearchParams(String(search).replace(/^\?/, ""));
  const type = hashParams.get("type") || searchParams.get("type") || first(query.type) || null;
  const accessToken = hashParams.get("access_token") || searchParams.get("access_token") || null;
  const refreshToken = hashParams.get("refresh_token") || searchParams.get("refresh_token") || null;
  const tokenHash = hashParams.get("token_hash") || searchParams.get("token_hash") || first(query.token_hash) || null;
  const isRecovery = type === "recovery" && Boolean(accessToken || tokenHash);
  return {
    isRecovery,
    type,
    accessToken,
    refreshToken,
    tokenHash,
  };
}

export function shouldShowPasswordReset({ event = null, link = null, hinted = false } = {}) {
  if (event === "PASSWORD_RECOVERY") return true;
  if (hinted) return true;
  return Boolean(link?.isRecovery);
}
