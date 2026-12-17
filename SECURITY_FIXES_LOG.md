# Security fixes — December 16, 2026

Work on branch `security-fixes`. Nothing here was merged or deployed. Values of keys are not written in this file.

## SQL and row level security

- `supabase/security_fixes.sql` — Idempotent script for the Supabase SQL editor. It removes anon and authenticated insert, update, and delete on `politicians` and the score tables (`politician_score_history`, `politician_score_sources`, `score_review_queue`, `politician_matches` when those tables exist). Logged-out visitors can still read public content (`politicians`, `throughline_events`, `pac_donors`, `elections`, and visible events). Signed-in users can save and report only their own `event_saves` and `event_flags` rows. A trigger increments `events.flag_count` so the browser does not update events. Profiles, quiz results, and quiz history are limited to the owner's row. Views in `public` are set to `security_invoker`. `get_feed_events` and `get_donation_breakdown` are switched to the caller when they do not read private tables. The script also adds `profiles.followed_dimensions` if that column is missing, and it does not drop or copy `followed_issues`.

## Session checks on routes that use the service role

- `pages/api/belief-question.js`, `components/BeliefQuestionCard.jsx` — Belief answers and profile score updates require the signed-in user's bearer token. The route no longer trusts a user id from the query or body. The card sends the session token.
- `pages/api/call/save-zip.js`, `components/ZipPrompt.jsx` — A ZIP lookup still works without an account. Writing the ZIP onto a profile happens only when the session user matches that profile. The prompt sends the token when someone is signed in.

## Email logging

- `pages/api/send-confirmation.js` (earlier the same day) — Stopped printing the start of the Resend API key in the server log. The key itself was already an environment variable.

## Quiz AI refine

- `pages/api/ai-refine.js`, `pages/quiz.jsx` — The route was an open proxy to Anthropic. It now returns 401 before any Anthropic call when there is no session. The body is limited to 32kb, the prompt to 8,000 characters, and `max_tokens` to 400. Each user is limited to 8 calls per 10 minutes on that server process. The quiz sends the session token.

## Username sign-in

- `pages/api/auth/username.js`, `components/AuthModal.jsx` — The route no longer returns an email address for a username. Username sign-in looks up the email on the server, checks the password there, and returns only session tokens. The sign-in form stores that session. The availability check used at sign-up still returns only whether the name is free, not an email.

## Call script

- `pages/api/call/generate-script.js`, `pages/call.jsx` — Generating a script requires a session and returns 401 before Claude is called otherwise. The body is limited to 16kb, each field and the built prompt have length caps, and `max_tokens` is capped at 800. Each user is limited to 6 calls per 10 minutes on that server process. The call log uses the session user id, not an id from the request. The call page sends the session token.

## Confirmation email

- `pages/api/send-confirmation.js` — Anyone could ask the site to email an address they supplied. The route now requires a session, sends only to that user's own confirmed email, ignores any recipient in the request, and allows 3 sends per user per hour on that server process. The response no longer includes the provider's raw error, and the log does not print the address.

## FEC key

- `enrich_pac_names.js`, `enrich_pac_dimensions.py` — Hardcoded FEC and Supabase keys were removed earlier on this branch. Both scripts read `FEC_API_KEY` from the environment and stop with a clear message if it is missing.
- `pages/api/fec-committee.js`, `pages/local.jsx` — The local page was calling the FEC API from the browser with `NEXT_PUBLIC_FEC_API_KEY`. That lookup now goes through a server route that reads `FEC_API_KEY`. If the variable is missing, the route returns a clear error and does not call FEC. The route keeps a one-hour name cache and allows 30 lookups per IP per 10 minutes on that server process.
- `pipeline_fec.js` — Listed in `.gitignore` and not present in this checkout, so it was not edited here. If a local copy still has a key pasted into the file, replace it with `FEC_API_KEY` before running it.
- There is no `.env.example` in the repo. The name to set is `FEC_API_KEY`.

## Daily roll-call votes

- `lib/refreshVotes.js`, `pages/api/cron/refresh-votes.js`, `scripts/refresh-votes.js`, `vercel.json`, `supabase/refresh_votes.sql` — A daily job writes federal roll calls into the existing `bill_votes` table. House votes come from Congress.gov (`CONGRESS_API_KEY`). Congress.gov does not publish Senate roll calls, so Senate votes come from the Senate's public roll-call feed and are matched to politicians already in the database. LegiScan (`LEGISCAN_API_KEY`) is used only if that Senate feed fails. The cron route rejects any request that does not send `Authorization: Bearer` plus `CRON_SECRET`. Vercel runs it once a day at 11:00 UTC. The same job can be run from the command line for a catch-up. Running it twice upserts the same `(govtrack_vote_id, bioguide_id)` row instead of inserting a duplicate.
- Writes use `SUPABASE_SERVICE_ROLE_KEY` on the server. The browser never sees that key or the Congress.gov key.

## Donor Alignment Score

- `lib/das.js`, `lib/donorIndustries.js`, `scripts/recalculate-das.js`, `supabase/das.sql` — DAS is the share of scored votes that matched donor money on that issue, not donation size. Details are in `BELIEF_ENGINE_CHANGES.md`. Matt runs `supabase/das.sql`, then `node scripts/recalculate-das.js`.

## Belief engine

- `BELIEF_ENGINE_CHANGES.md` — Daily questions are the main score, the save path is fixed, the 12-question quiz is optional, and Living Beliefs is scaffolded. Matt runs `supabase/belief_answers.sql` and `supabase/living_beliefs.sql`.

## Still open / Matt to do

- Run `supabase/security_fixes.sql` in the Supabase SQL editor. It is safe to run twice. Do not deploy from this branch until that has succeeded.
- Run `supabase/refresh_votes.sql` in the Supabase SQL editor if `bill_votes` is missing or does not yet have a unique key on `(govtrack_vote_id, bioguide_id)`. It is safe to run twice. If it prints a notice about duplicate rows, remove those duplicates and run it again.
- Set `CRON_SECRET` in the Vercel project (a long random string). Vercel sends it as `Authorization: Bearer <CRON_SECRET>` when the daily job runs. The route stays closed until this is set. The server also needs `CONGRESS_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `NEXT_PUBLIC_SUPABASE_URL`. Set `LEGISCAN_API_KEY` as well so the Senate fallback has a key if the Senate feed is down.
- Rotate the FEC API key at api.data.gov. The old value is still in git history.
- Rotate the Congress.gov key and the LegiScan key. Both were in the handoff document that used to be committed.
- Revoke the legacy Supabase JWT service-role secret in the Supabase dashboard and put the new value only in server environment variables. The old token was committed and is still in git history, so it can bypass row level security until it is revoked.
- The rate limits on AI refine, call scripts, and confirmation email live in memory on one server process. They reset on restart and are not shared across Vercel instances.
- `pages/api/call/log-action.js` still accepts a `user_id` from the request body and inserts with the service role. It does not check a session.
- `pages/api/enrich-pac-name.js` is still open to anyone. It uses the service role to write a PAC name supplied in the body.
- `pages/api/call/bills-for-rep.js` is still unauthenticated. It reads public vote data with the anon key and calls Congress.gov with the server key.
- `/api/auth/username` with `action=check` still tells a caller whether a username is taken. That is what sign-up needs. It does not return an email.
- Friend lookup on the profile page still reads other people's profiles from the browser, which the owner-only profile policy does not allow.
