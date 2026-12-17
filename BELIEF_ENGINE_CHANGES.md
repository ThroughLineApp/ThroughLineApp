# Belief engine changes — December 16, 2026

Work is on branch `security-fixes`. Nothing here was merged or deployed. Matt pastes the SQL himself.

## 1. Feed answers are the main score

Commit `965eca0`.

The 10-answer cutoff and the response weights were already in `pages/api/belief-question.js`. A quiz seed's weight is `max(0, 10 - answer count)`. At 10 answers on one issue the quiz weight is 0, so the feed answers outweigh the quiz. Below 10 they are blended. With no answers, the quiz score is kept. With answers and no quiz, the answers stand alone (the old code treated a missing quiz as 50, which pulled a new user toward the middle).

That math now lives only in `lib/beliefScoring.js`. `lib/beliefSave.js` reads the original quiz from `quiz_results` (highest `quiz_level`), not from the profile columns, so a score is not blended twice. It writes the result onto `profiles.score_*`.

Readers use `userDimensionScores(profile)` instead of treating `quiz_level` or `quiz_results` as the person's views:

- `components/ReceiptCard.jsx`
- `pages/explore.jsx`
- `pages/index.jsx`
- `pages/profile.jsx`
- `pages/politician/[slug].jsx`
- `pages/quiz.jsx` still stores the quiz itself in `quiz_results`, then asks `/api/belief-question` to recompute so feed answers are not wiped.

## 2. Daily Question save

Commit `8c4f00d`. Markup fix so the card builds: `4fe370a`.

Root cause of the empty table: the May 9 commit `eba6808` ("fix: belief-question nullsFirst ordering") only changed the GET that lists answers already given. The POST has always been an upsert on `(user_id, question_id)`. No SQL in the repo created that unique key. PostgREST rejects the upsert when the key is missing, so the insert never lands. Row level security is not the cause: the route writes with the service role, which bypasses it.

The card also hid the failure. A thrown request was marked "Answer saved", and a 500 left the chosen button locked with no error, so the person could not retry.

What changed:

- `pages/api/belief-question.js` still requires the session bearer token and still ignores a `user_id` in the body. It did not have a rate limit. It now allows 30 saves per 10 minutes on that server process, the same in-memory style as the other locked routes.
- `components/BeliefQuestionCard.jsx` shows the error and unlocks the buttons when a save fails.
- `supabase/belief_answers.sql` creates `user_question_responses` only if it is missing, adds `response` or `answered_at` only if they are missing, and adds a unique key on `(user_id, question_id)`. Safe to run twice. It does not delete rows.
- `scripts/test-belief.js` covers the scoring function and the save handler with a fake Supabase client. Result: `belief tests passed`.

## 3. Quiz is optional

Commit `9105cd2`.

The 12-question quiz stays available. It is no longer the thing that unlocks a profile.

- `pages/index.jsx` — the prompt says the quiz is optional and has Skip for now.
- `components/QuizNudgeCard.jsx` — copy says it can be dismissed. The dismiss button was already there.
- `components/BeliefQuestionCard.jsx` — after a few answers the card no longer replaces itself with a quiz button. The quiz is a text link.
- `pages/profile.jsx` — with no scores yet, the page points at the feed and offers the quiz as a second button.
- `pages/politician/[slug].jsx` — a match uses feed scores. Without them, the page offers the feed first and the quiz second.
- `pages/alerts.jsx` — the logged-out quiz button is labeled optional.

A signed-in person with no quiz still gets profile score columns when they answer a feed question, because `lib/beliefSave.js` inserts a profile row if one is missing.

## 4. Living Beliefs scaffold

Commit `0e079d1`.

`position_prompts` and `user_positions` are not in any SQL file, migration, or source file in this repo, so their live column names could not be copied. `supabase/living_beliefs.sql` creates them only when they are missing, and otherwise only adds a column the new code needs. It does not drop or rename columns.

Minimum columns the new code writes:

- `position_prompts`: `id`, `dimension`, `topic`, `prompt_text`, `active`, `created_at`
- `user_positions`: `id`, `user_id`, `prompt_id`, `dimension`, `response`, `answered_at`, unique on `(user_id, prompt_id)`

When a row already has text under another name (`question_text`, `question`, `text`, `body`, `issue`, `news_topic`, `position_prompt_id`), the reader uses that too.

- `pages/api/living-beliefs.js` — signed-in only, 20 saves per 10 minutes on that server process. GET returns one active prompt. POST saves the session user's answer and recomputes scores. No AI call.
- `components/LivingBeliefCard.jsx` — same five answers as the daily question.
- `pages/feed.jsx` — inserts the card with the same splice as the daily question, at every 5th receipt (5, 15, 25) while daily questions stay at 0, 10, 20.
- `lib/beliefSave.js` — `user_positions` answers are included in `scoreProfile`. If that table is missing, the daily question save still succeeds.

Generating a prompt from a breaking-news item is a TODO in `pages/api/living-beliefs.js`. It is not built.

## 5. SQL Matt runs

In the Supabase SQL editor, from this branch, in this order. Each script is safe to run twice.

1. `supabase/security_fixes.sql` if it has not been run yet.
2. `supabase/belief_answers.sql`
3. `supabase/living_beliefs.sql`

If a script prints a notice about duplicate rows, remove those duplicates and run that script again.

## Donor Alignment Score

The old scripts measured donation size. `pipeline_das.js` ranked members by how many large donations they had. `recalculate_das.js` added a log-scale of `corruption_contribution`, average gift size, and event count. Neither was called by the app. Both now start `scripts/recalculate-das.js`, and the only formula is `lib/das.js`.

A scored vote is a `bill_votes` row joined to a `throughline_events` row with a `dimension`, using the bill title and vote date. `bill_votes` has no dimension column. The issue tags that exist are `throughline_events.dimension` and `pac_donors.dimension` / `pac_donors.catcode`.

Donor money is classified with the OpenSecrets-style catcodes already in the importers (`lib/donorIndustries.js`). If the catcode is missing, an existing dimension is used. If that is missing, FEC organization type `L` (labor) maps to economic, because labor was already treated as economic. Corporation, membership, trade, cooperative, and non-stock corporation codes do not name one of the 12 issues, so those dollars are unclassified.

For each issue-tagged vote, the side with more classified donor dollars is the direction the money pointed. DAS is the share of a member's scored yea/nay votes on that side. It is stored in `donor_alignment_score` only when there are at least 10 scored votes and at least 25% of the money is classified. Otherwise the columns are null and the page says "Not enough data yet". `das_scored_votes` and `das_classified_pct` are added by `supabase/das.sql`.

The wording is "Votes lined up with top donors' interests X% of the time (N votes)", plus a line that this is a match, not proof donations caused the votes. Committee ids link to the FEC committee page.

Run `node scripts/test-das.js`. Then run `supabase/das.sql`, then `node scripts/recalculate-das.js`.

## Open questions

- The live `questions.id` type is not in the repo. The new `user_question_responses` table uses `uuid` for `question_id` only when the table itself is missing. If the live table already exists, its column types are left alone.
- `position_prompts` and `user_positions` had no checked-in definition. If production already has those tables under different required column names, the insert will fail until those names are matched. The script will not guess by renaming.
- The rate limits live in memory on one server process. They are not shared across Vercel instances.
- No prompt rows are seeded. The Living Beliefs card stays hidden until a `position_prompts` row exists.
- The production build was run locally with placeholder Supabase env vars and compiled. `node scripts/test-belief.js` printed `belief tests passed`.
