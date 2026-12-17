import { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { useAuth } from "../lib/auth";
import { topicsFromProfile, zipToState } from "../lib/feedUtils";
import { alignmentNote, feedCardAlignment } from "../lib/feedAlignment";
import beliefScoring from "../lib/beliefScoring";
import dasLib from "../lib/das";

const { userDimensionScores } = beliefScoring;
const { dasDisplay, DAS_NOTE } = dasLib;
import Nav from "../components/Nav";

// ── Global styles ────────────────────────────────────────────────────────────
const GLOBAL_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Barlow+Condensed:wght@400;600;700;800&family=Playfair+Display:ital,wght@1,400&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0a0b0d; font-family: 'Figtree', sans-serif; }
  @keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
`;

// ── Design tokens ────────────────────────────────────────────────────────────
const C = {
  bg: "#0a0b0d",
  card: "#11131a",
  cardHover: "#161922",
  gold: "#c9a84c",
  parchment: "#e8dfc8",
  parchmentDim: "#a89d88",
  red: "#c94c4c",
  blue: "#4c78c9",
  green: "#4ca87c",
  purple: "#8e4cc9",
  border: "rgba(201,168,76,0.15)",
  borderHover: "rgba(201,168,76,0.40)",
};

const DIMENSION_COLORS = {
  economic: "#c9a84c",
  healthcare: "#c94c78",
  climate: "#4ca87c",
  criminal: "#c94c4c",
  immigration: "#4c78c9",
  foreign: "#7c4cc9",
  education: "#c98e4c",
  freedom: "#4cc9c9",
  guns: "#c94c4c",
  housing: "#78c94c",
  tech: "#4c8ec9",
  voting: "#c94c9e",
};

const DIMENSION_LABELS = {
  economic: "Economic Policy",
  healthcare: "Healthcare",
  climate: "Climate & Energy",
  criminal: "Criminal Justice",
  immigration: "Immigration",
  foreign: "Foreign Policy",
  education: "Education",
  freedom: "Personal Freedom",
  guns: "Gun Policy",
  housing: "Housing & Urban",
  tech: "Tech & Privacy",
  voting: "Electoral Rights",
};

// ── Helpers ──────────────────────────────────────────────────────────────────
function formatCurrency(n) {
  if (!n) return "";
  if (n >= 1000000) return "$" + (n / 1000000).toFixed(1) + "M";
  if (n >= 1000) return "$" + (n / 1000).toFixed(0) + "K";
  return "$" + n.toLocaleString();
}

function partyColor(party) {
  if (party === "D") return "#4c78c9";
  if (party === "R") return "#c94c4c";
  return "#8e4cc9";
}

function partyLabel(party) {
  if (party === "D") return "Democrat";
  if (party === "R") return "Republican";
  return "Independent";
}

function fromApiEvent(event) {
  return {
    id: event.id,
    politician_id: event.politician_id,
    donor_name: event.donor_name,
    donation_amount: event.donation_amount,
    days_between: event.days_between,
    how_voted: event.how_voted,
    bill_name: event.bill_name,
    dimension: event.dimension,
    issue_tags: event.issue_tags,
    politician_scores: event.politician_scores,
    politicians: {
      name: event.politician_name,
      party: event.politician_party,
      state: event.politician_state,
      chamber: event.politician_chamber,
      slug: event.politician_slug,
      bioguide_id: event.politician_bioguide_id,
      donor_alignment_score: event.donor_alignment_score,
      das_scored_votes: event.das_scored_votes,
    },
  };
}

function dasColor(score) {
  if (score == null) return C.parchmentDim;
  return C.gold;
}

function bioguidePhotoUrl(bioguide_id) {
  if (!bioguide_id) return null;
  const letter = bioguide_id[0].toUpperCase();
  return `https://bioguide.congress.gov/bioguide/photo/${letter}/${bioguide_id}.jpg`;
}

// ── CorruptionCard ────────────────────────────────────────────────────────────
function CorruptionCard({ event, userDimensions, followedTopics, followedPoliticians, router, noLeftBorder, pacNameMap }) {
  const [imgError, setImgError] = useState(false);
  const [hovered, setHovered] = useState(false);
  const pol = event.politicians || {};
  const photoUrl = bioguidePhotoUrl(pol.bioguide_id);
  const pColor = partyColor(pol.party);
  const dasView = dasDisplay(pol);
  const das = dasView.ready ? dasView.score : null;

  // Resolved donor display name — look up PAC name from map, fall back to donor_name
  const donorDisplay = pacNameMap?.[event.donor_name] ||
    (event.donor_name && !event.donor_name.startsWith("C00") ? event.donor_name : null);

  // Filter out procedural / uninformative bill names
  const SKIP_BILL_PREFIXES = [
    "On the Cloture",
    "On the Nomination",
    "On the Motion",
    "On the Amendment",
    "On the Joint Resolution",
    "On the Resolution",
    "On the Conference",
    "On the Bill",
    "No short title",
  ];

  const billDisplay = (event.bill_name &&
    !SKIP_BILL_PREFIXES.some(prefix => event.bill_name.startsWith(prefix)))
    ? event.bill_name
    : null;

  // Build headline from available fields
  const parts = [];
  if (pol.name) parts.push(pol.name);
  if (event.how_voted) parts.push(`voted ${event.how_voted}`);
  if (billDisplay) parts.push(`on ${billDisplay}`);
  if (event.days_between && donorDisplay) {
    parts.push(`— ${event.days_between} days after a ${formatCurrency(event.donation_amount)} donation from ${donorDisplay}`);
  } else if (event.days_between && event.donation_amount) {
    parts.push(`— ${event.days_between} days after a ${formatCurrency(event.donation_amount)} donation`);
  }
  const headline = parts.length > 0 ? parts.join(" ") + "." : "";

  const dimColor = DIMENSION_COLORS[event.dimension] || C.gold;
  const dimLabel = DIMENSION_LABELS[event.dimension] || event.dimension;
  const userCaresDimension =
    userDimensions &&
    event.dimension &&
    userDimensions[event.dimension] != null;
  const alignment = feedCardAlignment(event, {
    topics: followedTopics,
    politicians: followedPoliticians,
    userScores: userDimensions,
  });
  const alignmentNoteText = alignmentNote(alignment);
  const accent = alignment.tone === "aligned" ? C.green : alignment.tone === "misaligned" ? C.red : "#c9a84c";

  return (
    <div
      data-alignment={alignment.tone}
      onClick={() => pol.slug && router.push("/politician/" + pol.slug)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? C.cardHover : C.card,
        borderRadius: noLeftBorder ? 0 : 8,
        borderLeft: noLeftBorder ? "none" : `3px solid ${accent}`,
        overflow: "hidden",
        padding: 16,
        cursor: pol.slug ? "pointer" : "default",
        transition: "background 0.15s ease",
        animation: "fadeIn 0.3s ease forwards",
      }}
    >
      {/* Top row */}
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <div style={{ position: "relative", flexShrink: 0 }}>
          {photoUrl && !imgError ? (
            <img
              src={photoUrl}
              alt={pol.name || "Politician"}
              onError={() => setImgError(true)}
              style={{
                width: 44, height: 44, borderRadius: "50%",
                objectFit: "cover", border: `2px solid ${pColor}`,
              }}
            />
          ) : (
            <div style={{
              width: 44, height: 44, borderRadius: "50%",
              background: pColor,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 18, fontWeight: 700, color: "#e8dfc8",
            }}>
              {pol.name ? pol.name.charAt(0) : "?"}
            </div>
          )}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{
            fontFamily: "'Barlow Condensed', sans-serif",
            fontWeight: 700, fontSize: 16,
            color: C.parchment,
            whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
          }}>{pol.name || "Unknown"}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 5, marginTop: 2, flexWrap: "wrap" }}>
            <span style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 10, fontWeight: 700,
              color: pColor,
              background: pColor + "22",
              padding: "1px 6px", borderRadius: 10,
              letterSpacing: "0.05em",
            }}>{partyLabel(pol.party)}</span>
            {pol.state && (
              <span style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: C.parchmentDim }}>
                {pol.state}
              </span>
            )}
            {pol.chamber && (
              <span style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: C.parchmentDim }}>
                · {pol.chamber === "senate" ? "Senate" : "House"}
              </span>
            )}
          </div>
        </div>
        {das != null && (
          <div style={{ flexShrink: 0, textAlign: "center" }}>
            <div style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 20, fontWeight: 700,
              color: dasColor(das),
            }}>{das}</div>
            <div style={{
              fontFamily: "'Figtree', sans-serif",
              fontSize: 9, color: C.parchmentDim,
              letterSpacing: "0.08em",
            }}>DAS</div>
          </div>
        )}
      </div>

      {/* Headline */}
      {headline && (
        <p style={{
          fontFamily: "'Playfair Display', serif",
          fontStyle: "italic",
          fontSize: 15, color: C.parchment,
          lineHeight: 1.45, marginTop: 12,
        }}>{headline}</p>
      )}

      {/* Dimension pill */}
      {(event.dimension || alignment.tone !== "neutral") && (
        <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {event.dimension && (
            <span style={{
              display: "inline-block",
              background: dimColor + "22",
              border: `1px solid ${dimColor}44`,
              color: dimColor,
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 10, fontWeight: 700,
              letterSpacing: "0.1em",
              padding: "2px 8px", borderRadius: 10,
              textTransform: "uppercase",
            }}>{dimLabel}</span>
          )}
          {alignment.tone !== "neutral" && (
            <span
              title={alignmentNoteText}
              aria-label={alignmentNoteText}
              style={{
                display: "inline-block",
                background: alignment.tone === "aligned" ? "rgba(76,168,124,0.12)" : "rgba(201,76,76,0.12)",
                border: `1px solid ${alignment.tone === "aligned" ? "rgba(76,168,124,0.35)" : "rgba(201,76,76,0.35)"}`,
                color: accent,
                fontFamily: "'Barlow Condensed', sans-serif",
                fontSize: 10, fontWeight: 700,
                letterSpacing: "0.1em",
                padding: "2px 8px", borderRadius: 10,
                textTransform: "uppercase",
              }}
            >{alignment.label}</span>
          )}
        </div>
      )}

      {/* DAS impact line */}
      <div style={{
        fontFamily: "'Figtree', sans-serif",
        fontSize: 11, color: C.parchmentDim,
        marginTop: 6, lineHeight: 1.4,
      }}>{dasView.text}. {dasView.ready ? DAS_NOTE : ""}</div>

      {/* Ideology match line */}
      {userCaresDimension && (
        <div style={{
          fontFamily: "'Playfair Display', serif",
          fontStyle: "italic",
          fontSize: 12, color: C.gold,
          marginTop: 4,
        }}>This affects an issue you care about: {dimLabel}</div>
      )}

      {/* CTA row */}
      <div style={{
        marginTop: 12,
        borderTop: "1px solid rgba(201,168,76,0.10)",
        paddingTop: 10,
      }}>
        <span style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontSize: 11, letterSpacing: "0.15em",
          color: C.gold,
        }}>VIEW THROUGHLINE →</span>
      </div>
    </div>
  );
}

// ── QuizPromptCard ────────────────────────────────────────────────────────────
function QuizPromptCard({ router }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem("throughline_quiz_prompt_dismissed") === "1") setHidden(true);
    } catch (_) {}
  }, []);
  if (hidden) return null;
  const skip = () => {
    try { localStorage.setItem("throughline_quiz_prompt_dismissed", "1"); } catch (_) {}
    setHidden(true);
  };
  return (
    <div style={{
      background: C.card,
      borderRadius: 8,
      padding: 24,
      textAlign: "center",
      border: "1px solid rgba(201,168,76,0.25)",
    }}>
      <svg
        width={60} height={60} viewBox="0 0 60 60"
        style={{ opacity: 0.4, marginBottom: 12, display: "block", margin: "0 auto 12px" }}
      >
        <polygon
          points="30,4 54,17 54,43 30,56 6,43 6,17"
          fill="none" stroke="#c9a84c" strokeWidth="1.5"
        />
        <polygon
          points="30,14 44,22 44,38 30,46 16,38 16,22"
          fill="none" stroke="#c9a84c" strokeWidth="0.75" opacity="0.5"
        />
      </svg>
      <div style={{
        fontFamily: "'Barlow Condensed', sans-serif",
        fontSize: 22, fontWeight: 700,
        color: C.parchment, marginBottom: 8,
      }}>Want a faster start?</div>
      <div style={{
        fontFamily: "'Figtree', sans-serif",
        fontSize: 13, color: C.parchmentDim,
        lineHeight: 1.5,
      }}>Daily questions in the feed build your profile. The 12-question quiz is optional.</div>
      <button
        onClick={() => router.push("/quiz")}
        style={{
          width: "100%",
          marginTop: 20,
          fontFamily: "'Barlow Condensed', sans-serif",
          fontSize: 16, fontWeight: 700,
          letterSpacing: "0.2em",
          color: "#0a0b0d",
          background: "#c9a84c",
          border: "none",
          borderRadius: 4,
          padding: 14,
          cursor: "pointer",
        }}
      >TAKE THE OPTIONAL QUIZ</button>
      <button
        onClick={skip}
        style={{
          marginTop: 10,
          background: "transparent",
          border: "none",
          color: C.parchmentDim,
          fontFamily: "'Figtree', sans-serif",
          fontSize: 13,
          cursor: "pointer",
          textDecoration: "underline",
        }}
      >Skip for now</button>
    </div>
  );
}

// ── SkeletonCard ──────────────────────────────────────────────────────────────
function SkeletonCard() {
  const bar = (w, h, extra = {}) => (
    <div style={{
      height: h, width: w,
      background: "rgba(201,168,76,0.06)",
      borderRadius: 4,
      animation: "pulse 1.4s infinite",
      ...extra,
    }} />
  );
  return (
    <div style={{ background: C.card, borderRadius: 8, padding: 16, overflow: "hidden" }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
        <div style={{
          width: 44, height: 44, borderRadius: "50%",
          background: "rgba(201,168,76,0.06)",
          animation: "pulse 1.4s infinite",
          flexShrink: 0,
        }} />
        <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
          {bar("55%", 14)}
          {bar("35%", 10)}
        </div>
        {bar(36, 36, { borderRadius: 4 })}
      </div>
      {bar("92%", 13, { marginBottom: 6 })}
      {bar("78%", 13, { marginBottom: 6 })}
      {bar("62%", 13, { marginBottom: 10 })}
      {bar("28%", 20, { borderRadius: 10 })}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function FeedPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading } = useAuth();
  const [cards, setCards] = useState([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState(null);

  const quizScores = userDimensionScores(profile);
  const hasQuiz = quizScores != null;

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    async function loadFeed() {
      setFeedLoading(true);
      setFeedError(null);
      try {
        const params = new URLSearchParams({ page: "0", pageSize: "20" });
        let zip = profile?.zip_code || "";
        if (!zip) {
          try { zip = localStorage.getItem("throughline_zip") || ""; } catch (_) {}
        }
        const state = zipToState(String(zip || ""));
        if (state && state !== "AA") params.set("state", state);

        const res = await fetch(`/api/feed?${params.toString()}`);
        const data = await res.json();
        if (cancelled) return;
        if (data.fallback) throw new Error("Feed unavailable");

        const feedCards = (data.events || []).map((event) => ({
          type: "corruption",
          event: fromApiEvent(event),
        }));
        if (!hasQuiz) {
          feedCards.splice(Math.min(2, feedCards.length), 0, { type: "quiz_prompt" });
        }
        setCards(feedCards);
      } catch (e) {
        console.error("Feed load error:", e.message);
        if (!cancelled) setFeedError("Something went wrong loading the feed.");
      } finally {
        if (!cancelled) setFeedLoading(false);
      }
    }

    loadFeed();
    return () => { cancelled = true; };
  }, [authLoading, user?.id, profile?.zip_code, hasQuiz]);

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{
      transform: "none",
      overflowX: "visible",
      overflowY: "visible",
    }}>
      <Head>
        <title>Throughline — Every vote has a price. We show you the receipt.</title>
        <meta
          name="description"
          content="Track the money behind every congressional vote. See which politicians vote for their donors."
        />
      </Head>
      <style>{GLOBAL_STYLES}</style>

      <Nav />

      <div style={{
        maxWidth: 600,
        margin: "0 auto",
        paddingTop: 28,
        paddingBottom: "120px",
        paddingLeft: 16,
        paddingRight: 16,
      }}>
        <div style={{ marginBottom: 16 }}>
          <div style={{
            fontFamily: "'Barlow Condensed', sans-serif",
            fontWeight: 800, fontSize: 28, letterSpacing: "0.04em",
            color: C.parchment,
          }}>The receipt feed</div>
          <div style={{
            fontFamily: "'Figtree', sans-serif",
            fontSize: 14, color: C.parchmentDim, lineHeight: 1.5, marginTop: 4,
          }}>
            Money in, votes out — the newest congressional receipts, with your delegation first.
          </div>
        </div>
        {feedLoading ? (
          // Skeleton loading state
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {[0, 1, 2, 3].map((i) => <SkeletonCard key={i} />)}
          </div>
        ) : feedError ? (
          // Error state
          <div style={{
            textAlign: "center",
            padding: "60px 24px",
            fontFamily: "'Figtree', sans-serif",
            fontSize: 14,
            color: "#a89d88",
            lineHeight: 1.6,
          }}>
            <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="#c9a84c" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 12, display: "block", margin: "0 auto 12px" }}>
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <div style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 16, fontWeight: 700,
              color: "#e8dfc8", marginBottom: 8,
            }}>Something went wrong</div>
            {feedError}
          </div>
        ) : cards.length === 0 ? (
          // Empty state
          <div style={{
            textAlign: "center",
            padding: "60px 24px",
            fontFamily: "'Figtree', sans-serif",
            fontSize: 14,
            color: "#a89d88",
            lineHeight: 1.6,
          }}>
            <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="#c9a84c" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 12, display: "block", margin: "0 auto 12px" }}>
              <path d="M5 12.55a11 11 0 0114.08 0"/>
              <path d="M1.42 9a16 16 0 0121.16 0"/>
              <path d="M8.53 16.11a6 6 0 016.95 0"/>
              <circle cx="12" cy="20" r="1"/>
            </svg>
            <div style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontSize: 16, fontWeight: 700,
              color: "#e8dfc8", marginBottom: 8,
            }}>No receipts yet</div>
            Donation-to-vote matches show up here as the congressional record updates.
          </div>
        ) : (
          // Feed cards
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {cards.map((card, idx) => {
              if (card.type === "quiz_prompt") {
                return <QuizPromptCard key="quiz-prompt" router={router} />;
              }
              return (
                <CorruptionCard
                  key={card.event.id || idx}
                  event={card.event}
                  userDimensions={quizScores}
                  followedTopics={topicsFromProfile(profile)}
                  followedPoliticians={profile?.followed_politicians}
                  router={router}
                />
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
