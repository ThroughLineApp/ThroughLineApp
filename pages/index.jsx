import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/router";
import { useAuth } from "../lib/auth";
import SeoHead from "../components/SeoHead";
import { topicsFromProfile, zipToState } from "../lib/feedUtils";
import { alignmentNote, feedCardAlignment, viewerVoteAlignment } from "../lib/feedAlignment";
import { chamberLabel } from "../lib/chamber";
import { assembleHomeFeedCards } from "../lib/homeFeed";
import { readStoredZip, writeStoredZip } from "../lib/heroSearch";
import { persistZipForUser, repsFromLookup, resolveSavedZip } from "../lib/savedZip";
import { applyPacAttribution } from "../lib/donorDisplay";
import { formatDonorNamesClient } from "../lib/formatDonorNamesClient";
import storyLib from "../lib/throughlineStories";

const { hasAnyFollows } = storyLib;
import landingThroughlineData from "../data/landingThroughlines";

const landingThroughlines = landingThroughlineData.landingThroughlines;
import supabase from "../lib/supabase";
import beliefScoring from "../lib/beliefScoring";
import dasLib from "../lib/das";

const { userDimensionScores } = beliefScoring;
const { dasDisplay, DAS_NOTE } = dasLib;
import Nav from "../components/Nav";
import PlainEnglishTldr from "../components/PlainEnglishTldr";
import HeroLanding from "../components/HeroLanding";
import ThroughlineStoryCard, { DonationLegend } from "../components/ThroughlineStoryCard";
import MixedFeedCard from "../components/MixedFeedCard";
import mixedFeed from "../lib/mixedFeed";
import FeedDashboard from "../components/FeedDashboard";

const { interleaveFeed } = mixedFeed;
import RepDelegationCards from "../components/RepDelegationCards";
import billTitleView from "../lib/billTitleView";

const { disambiguateShortTitles } = billTitleView;

// ── Global styles ────────────────────────────────────────────────────────────
const GLOBAL_STYLES = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0a0b0d; font-family: var(--tl-sans); }
  @keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }

  .tl-how { margin-bottom: 22px; }
  .tl-how-kicker {
    font-family: var(--tl-sans);
    font-size: 12px;
    letter-spacing: 0.18em;
    color: #c9a84c;
    margin-bottom: 8px;
  }
  .tl-how-lead {
    font-family: var(--tl-sans);
    font-weight: 600;
    font-size: 16px;
    line-height: 1.35;
    color: #e8dfc8;
    margin: 0 0 14px;
  }
  .tl-how-steps {
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 0;
    margin: 0;
    padding: 0;
  }
  .tl-how-step {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    column-gap: 12px;
    align-items: stretch;
  }
  .tl-how-rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 12px;
  }
  .tl-how-num {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    border: 1px solid rgba(201,168,76,0.55);
    background: #11131a;
    color: #c9a84c;
    font-family: var(--tl-sans);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.04em;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    position: relative;
    z-index: 1;
  }
  .tl-how-line {
    width: 1px;
    flex: 1;
    min-height: 12px;
    margin-top: 4px;
    background: linear-gradient(to bottom, rgba(201,168,76,0.55), rgba(201,168,76,0.14));
  }
  .tl-how-step:last-child .tl-how-line { display: none; }
  .tl-how-card {
    background: #11131a;
    border: 1px solid rgba(201,168,76,0.15);
    border-radius: 8px;
    padding: 12px 14px 13px;
    margin-bottom: 10px;
    min-width: 0;
  }
  .tl-how-step:last-child .tl-how-card { margin-bottom: 0; }
  .tl-how-card-num { display: none; }
  .tl-how-title {
    font-family: var(--tl-sans);
    font-weight: 700;
    font-size: 15px;
    color: #e8dfc8;
    margin-bottom: 4px;
  }
  .tl-how-body {
    font-family: var(--tl-sans);
    font-size: 13px;
    color: #a89d88;
    line-height: 1.45;
  }

  @media (min-width: 768px) {
    .tl-how { margin-bottom: 26px; }
    .tl-how-lead { font-size: 17px; margin-bottom: 16px; }
    .tl-how-steps {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
      align-items: stretch;
    }
    .tl-how-step {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .tl-how-rail { display: none; }
    .tl-how-card {
      flex: 1;
      height: 100%;
      margin-bottom: 0;
      padding: 14px 14px 16px;
      display: flex;
      flex-direction: column;
    }
    .tl-how-card-num {
      display: block;
      font-family: var(--tl-sans);
      font-size: 11px;
      color: #c9a84c;
      letter-spacing: 0.12em;
      margin-bottom: 6px;
    }
  }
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
function partyColor(party) {
  if (party === "D") return "#4c78c9";
  if (party === "R") return "#c94c4c";
  return "#8e4cc9";
}

function partyLabel(party) {
  if (!party) return "";
  return `Party ${party}`;
}

function fromApiEvent(event) {
  return {
    id: event.id,
    politician_id: event.politician_id,
    donor_name: event.donor_name,
    donor_pac_id: event.donor_pac_id || null,
    donor_industry: event.donor_industry,
    donor_goal: event.donor_goal,
    donation_amount: event.donation_amount,
    donation_date: event.donation_date,
    days_between: event.days_between,
    how_voted: event.how_voted,
    vote_date: event.vote_date,
    vote_type: event.vote_type,
    vote_impact: event.vote_impact,
    bill_name: event.bill_name,
    bill_name_enriched: event.bill_name_enriched,
    bill_title: event.bill_title || null,
    short_title: event.short_title || null,
    displayTitle: event.displayTitle || event.display_title || null,
    procedural_step: event.procedural_step || null,
    vote_question: event.vote_question || null,
    policy_area: event.policy_area || null,
    donor_share: event.donor_share ?? null,
    bill_id: event.bill_id,
    donor_interest_vote: event.donor_interest_vote || null,
    donor_interest_rule: event.donor_interest_rule || null,
    donor_interest_side: event.donor_interest_side || null,
    throughline_summary: event.throughline_summary,
    relevant_excerpt: event.relevant_excerpt,
    dimension: event.dimension,
    issue_tags: event.issue_tags,
    politician_scores: event.politician_scores,
    big_money_alignment: event.big_money_alignment ?? null,
    big_money_share: event.big_money_share ?? null,
    big_money_amount: event.big_money_amount ?? null,
    recorded_money_total: event.recorded_money_total ?? null,
    big_money_scored_votes: event.big_money_scored_votes ?? null,
    small_donor_alignment: event.small_donor_alignment ?? null,
    small_donor_basis: event.small_donor_basis ?? null,
    small_dollar_share: event.small_dollar_share ?? null,
    small_donor_percentile: event.small_donor_percentile ?? null,
    politicians: {
      name: event.politician_name,
      party: event.politician_party,
      state: event.politician_state,
      chamber: event.politician_chamber,
      slug: event.politician_slug,
      bioguide_id: event.politician_bioguide_id,
      donor_alignment_score: event.donor_alignment_score,
      das_scored_votes: event.das_scored_votes,
      big_money_alignment: event.big_money_alignment ?? null,
      big_money_share: event.big_money_share ?? null,
      big_money_amount: event.big_money_amount ?? null,
      recorded_money_total: event.recorded_money_total ?? null,
      big_money_scored_votes: event.big_money_scored_votes ?? null,
      small_donor_alignment: event.small_donor_alignment ?? null,
      small_donor_basis: event.small_donor_basis ?? null,
      small_dollar_share: event.small_dollar_share ?? null,
      small_donor_percentile: event.small_donor_percentile ?? null,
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

// ── ReceiptFeedCard ───────────────────────────────────────────────────────────
function withViewerAlignment(story, userScores, alignment) {
  const issues = story.issues?.length ? story.issues : (story.dimension ? [story.dimension] : []);
  const cares = userScores && issues.find((issue) => userScores[issue] != null);
  return {
    ...story,
    voteAlignment: viewerVoteAlignment(story.howVoted, issues, userScores),
    alignmentLabel: alignment?.tone && alignment.tone !== "neutral" ? alignment.label : story.alignmentLabel || null,
    caresIssue: cares || null,
  };
}

function withAttribution(story, attributions) {
  const donors = (story.donors || []).map((donor) => {
    const row = donor.pacId ? attributions[donor.pacId] : null;
    return applyPacAttribution(donor, row);
  });
  return { ...story, donors };
}

function eventToStory(event, alignment) {
  const pol = event.politicians || {};
  const pacId = event.donor_pac_id || (/^C\d{8}$/i.test(event.donor_name || "") ? String(event.donor_name).toUpperCase() : null);
  return {
    id: event.id,
    kind: "throughline",
    politicianId: event.politician_id || pol.id || null,
    politicianName: pol.name || event.politician_name,
    politicianSlug: pol.slug,
    bioguideId: pol.bioguide_id,
    big_money_alignment: event.big_money_alignment ?? pol.big_money_alignment ?? null,
    big_money_share: event.big_money_share ?? pol.big_money_share ?? null,
    big_money_amount: event.big_money_amount ?? pol.big_money_amount ?? null,
    recorded_money_total: event.recorded_money_total ?? pol.recorded_money_total ?? null,
    big_money_scored_votes: event.big_money_scored_votes ?? pol.big_money_scored_votes ?? null,
    small_donor_alignment: event.small_donor_alignment ?? pol.small_donor_alignment ?? null,
    small_donor_basis: event.small_donor_basis ?? pol.small_donor_basis ?? null,
    small_dollar_share: event.small_dollar_share ?? pol.small_dollar_share ?? null,
    small_donor_percentile: event.small_donor_percentile ?? pol.small_donor_percentile ?? null,
    party: pol.party,
    state: pol.state,
    billName: event.short_title || event.bill_title || event.bill_name_enriched || event.bill_name,
    billTitle: event.bill_title || null,
    officialTitle: event.bill_title || event.bill_name_enriched || null,
    shortTitle: event.short_title || null,
    displayTitle: event.displayTitle || event.display_title || null,
    proceduralStep: event.procedural_step || null,
    voteQuestion: event.vote_question || event.bill_name,
    bill_id: event.bill_id || null,
    policyArea: event.policy_area || null,
    voteDate: event.vote_date,
    howVoted: event.how_voted,
    donorInterestVote: event.donor_interest_vote || null,
    donorInterestSide: event.donor_interest_side || null,
    donorInterestRule: event.donor_interest_rule || null,
    issues: event.issue_tags?.length ? event.issue_tags : [],
    alignmentLabel: alignment?.tone && alignment.tone !== "neutral" ? alignment.label : null,
    dimension: event.dimension || null,
    donors: [{
      pacId,
      name: event.donor_name,
      amount: event.donation_amount,
      date: event.donation_date,
      fecUrl: pacId ? `https://www.fec.gov/data/committee/${pacId}/` : null,
      donationKind: event.donation_kind || "pac",
      causeLabel: event.cause_label || event.donor_industry || null,
      industry: event.industry || null,
      organizationType: event.organization_type || null,
      logoUrl: event.logo_url || null,
    }],
    donorShare: event.donor_share ?? null,
    detailHref: event.id ? `/receipt/${event.id}` : null,
    voteUrl: event.source_url || null,
    billUrl: event.bill_link || null,
  };
}

function ReceiptFeedCard({ event, userDimensions, followedTopics, followedPoliticians, attributions }) {
  const alignment = feedCardAlignment(event, {
    topics: followedTopics,
    politicians: followedPoliticians,
    userScores: userDimensions,
  });
  const story = withViewerAlignment(withAttribution(eventToStory(event, alignment), attributions || {}), userDimensions, alignment);
  return <ThroughlineStoryCard story={story} detailHref={event.id ? `/receipt/${event.id}` : null} />;
}

function OptionalQuizCard({ router }) {
  return (
    <div style={{
      background: C.card,
      borderRadius: 8,
      padding: "18px 20px",
      border: "1px solid rgba(201,168,76,0.18)",
    }}>
      <div style={{
        fontFamily: "var(--tl-sans)",
        fontSize: 15,
        color: C.parchment,
        lineHeight: 1.55,
        marginBottom: 12,
      }}>
        See how your reps line up with your views — optional, ~4 minutes, no login.
      </div>
      <button
        type="button"
        onClick={() => router.push("/quiz")}
        style={{
          background: "transparent",
          border: "1px solid rgba(201,168,76,0.4)",
          color: C.gold,
          borderRadius: 4,
          padding: "8px 14px",
          fontFamily: "var(--tl-sans)",
          fontSize: 13,
          cursor: "pointer",
        }}
      >
        Take the optional quiz
      </button>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    {
      n: "1",
      title: "Follow the money",
      body: "See which PACs, companies, and industry groups funded a member of Congress before a bill came up.",
    },
    {
      n: "2",
      title: "Check the vote",
      body: "Match that funding against how they actually voted — especially when it goes against their own constituents.",
    },
    {
      n: "3",
      title: "See the throughline",
      body: "Donation and vote, side by side on one receipt. You draw your own conclusion.",
    },
  ];
  return (
    <section className="tl-how" aria-label="How it works">
      <div className="tl-how-kicker">HOW IT WORKS</div>
      <p className="tl-how-lead">
        Why did they vote against what their own constituents want? Follow the money.
      </p>
      <ol className="tl-how-steps">
        {steps.map((step) => (
          <li key={step.n} className="tl-how-step">
            <div className="tl-how-rail" aria-hidden="true">
              <div className="tl-how-num">{step.n}</div>
              <div className="tl-how-line" />
            </div>
            <div className="tl-how-card">
              <div className="tl-how-card-num">{step.n}</div>
              <div className="tl-how-title">{step.title}</div>
              <div className="tl-how-body">{step.body}</div>
            </div>
          </li>
        ))}
      </ol>
    </section>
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

function DelegationStrip({ zip, reps, onClear }) {
  if (!zip) return null;
  const state = zipToState(zip);
  return (
    <div id="delegation" style={{
      background: C.card,
      border: `1px solid ${C.border}`,
      borderRadius: 8,
      padding: "12px 14px",
      marginBottom: 16,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchmentDim, lineHeight: 1.45 }}>
          {state ? `Your ${state} delegation lifts to the top of the receipt feed.` : "Your ZIP is saved. Delegation receipts lift to the top of the feed."}
        </div>
        <div style={{
          fontFamily: "var(--tl-sans)",
          fontSize: 11,
          color: C.gold,
          background: "rgba(201,168,76,0.12)",
          borderRadius: 20,
          padding: "3px 10px",
          whiteSpace: "nowrap",
        }}>ZIP {zip}</div>
      </div>
      {reps?.length > 0 && (
        <div style={{ marginTop: 8, fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchment }}>
          {reps.map((rep) => `${rep.name} · ${chamberLabel(rep.chamber)}`).join("  ·  ")}
        </div>
      )}
      {onClear && (
        <button
          type="button"
          onClick={onClear}
          style={{
            marginTop: 8,
            background: "none",
            border: "none",
            color: C.parchmentDim,
            fontFamily: "var(--tl-sans)",
            fontSize: 12,
            cursor: "pointer",
            textDecoration: "underline",
            padding: 0,
          }}
        >
          Change ZIP
        </button>
      )}
    </div>
  );
}

function ZipDelegationForm({ zip, setZip, onSave, savedZip }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(zip);
      }}
      style={{
        display: "flex",
        gap: 8,
        marginBottom: 20,
        alignItems: "center",
      }}
    >
      <label htmlFor="feed-zip" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
        ZIP code
      </label>
      <input
        id="feed-zip"
        type="text"
        inputMode="numeric"
        maxLength={5}
        placeholder="Optional ZIP for your delegation"
        value={zip}
        onChange={(e) => setZip(e.target.value.replace(/\D/g, "").slice(0, 5))}
        style={{
          flex: 1,
          background: C.card,
          border: `1px solid ${C.border}`,
          borderRadius: 6,
          padding: "10px 12px",
          color: C.parchment,
          fontFamily: "var(--tl-sans)",
          fontSize: 14,
        }}
      />
      <button
        type="submit"
        style={{
          background: C.gold,
          color: "#0a0b0d",
          border: "none",
          borderRadius: 6,
          padding: "10px 14px",
          fontFamily: "var(--tl-sans)",
          fontWeight: 700,
          fontSize: 13,
          cursor: "pointer",
        }}
      >
        {savedZip ? "Update" : "Apply ZIP"}
      </button>
    </form>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function FeedPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading, followDonor, isFollowingDonor } = useAuth();
  const [cards, setCards] = useState([]);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState(null);
  const [savedZip, setSavedZip] = useState("");
  const [zipDraft, setZipDraft] = useState("");
  const [delegation, setDelegation] = useState([]);
  const [stories, setStories] = useState([]);
  const [landingStories, setLandingStories] = useState(landingThroughlines);
  const [mixedExtras, setMixedExtras] = useState({ votes: [], news: [], videos: [] });
  const [attributions, setAttributions] = useState({});
  const feedAnchor = useRef(null);

  useEffect(() => {
    const names = landingThroughlines.flatMap((story) => (story.donors || []).map((donor) => donor.name));
    let cancelled = false;
    formatDonorNamesClient(names).then((formatted) => {
      if (cancelled) return;
      setLandingStories(landingThroughlines.map((story) => ({
        ...story,
        donors: (story.donors || []).map((donor) => ({ ...donor, name: formatted[donor.name] || donor.name })),
      })));
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    const ids = new Set();
    for (const story of landingThroughlineData.landingThroughlines) {
      for (const donor of story.donors || []) if (donor.pacId) ids.add(donor.pacId);
    }
    for (const story of stories) {
      for (const donor of story.donors || []) if (donor.pacId) ids.add(donor.pacId);
    }
    for (const card of cards) {
      if (card.event?.donor_pac_id) ids.add(card.event.donor_pac_id);
    }
    if (!ids.size) return;
    let cancelled = false;
    const list = [...ids];
    Promise.all(Array.from({ length: Math.ceil(list.length / 40) }, (_, index) => {
      const chunk = list.slice(index * 40, index * 40 + 40);
      return fetch(`/api/pac-attributions?ids=${chunk.join(",")}`).then((res) => res.json());
    }))
      .then((pages) => {
        if (cancelled) return;
        const merged = {};
        for (const page of pages) Object.assign(merged, page.attributions || {});
        setAttributions(merged);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [stories, cards]);

  const quizScores = userDimensionScores(profile);
  const hasQuiz = quizScores != null;
  const followedTopics = topicsFromProfile(profile);
  const topicsKey = followedTopics.join("|");
  const followsKey = (profile?.followed_politicians || []).join("|");

  useEffect(() => {
    const stored = readStoredZip();
    const zip = resolveSavedZip(profile) || stored || "";
    if (zip) {
      setSavedZip(zip);
      setZipDraft(zip);
    }
  }, [profile?.zip_code]);

  useEffect(() => {
    if (!savedZip) {
      setDelegation([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/call/lookup-zip?zip=${encodeURIComponent(savedZip)}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        setDelegation(repsFromLookup(data));
      })
      .catch(() => {
        if (!cancelled) setDelegation([]);
      });
    return () => { cancelled = true; };
  }, [savedZip]);

  useEffect(() => {
    let cancelled = false;
    let idleId = null;
    let timeoutId = null;

    async function loadFeed() {
      setFeedLoading(true);
      setFeedError(null);
      try {
        const params = new URLSearchParams({ page: "0", pageSize: "20" });
        const zip = resolveSavedZip(profile) || savedZip || "";
        const state = zipToState(String(zip || ""));
        if (state && state !== "AA") params.set("state", state);
        if (!authLoading && user && profile?.followed_politicians?.length > 0) {
          params.set("follows", profile.followed_politicians.join(","));
        }
        if (!authLoading && user && followedTopics.length > 0) {
          params.set("topicMode", "following");
          params.set("topics", followedTopics.join(","));
        }

        const res = await fetch(`/api/feed?${params.toString()}`);
        const data = await res.json();
        if (cancelled) return;
        if (data.fallback) throw new Error("Feed unavailable");

        const events = disambiguateShortTitles((data.events || []).map(fromApiEvent));
        setCards(assembleHomeFeedCards(events, { includeOptionalQuiz: !hasQuiz }));
        const mixedParams = new URLSearchParams();
        if (!authLoading && user && profile?.followed_politicians?.length > 0) {
          mixedParams.set("follows", profile.followed_politicians.join(","));
        }
        if (!authLoading && user && followedTopics.length > 0) {
          mixedParams.set("topics", followedTopics.join(","));
        }
        fetch(`/api/feed/mixed?${mixedParams.toString()}`)
          .then((mixedRes) => mixedRes.json())
          .then((mixed) => {
            if (!cancelled) setMixedExtras({ votes: mixed.votes || [], news: mixed.news || [], videos: mixed.videos || [] });
          })
          .catch(() => {});
      } catch (e) {
        console.error("Feed load error:", e.message);
        if (!cancelled) setFeedError("Something went wrong loading the feed.");
      } finally {
        if (!cancelled) setFeedLoading(false);
      }
    }

    const startFeed = () => {
      if (!cancelled) loadFeed();
    };

    // Paint the hero and first screen before the receipt feed request starts.
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(startFeed, { timeout: 600 });
    } else {
      timeoutId = window.setTimeout(startFeed, 0);
    }

    return () => {
      cancelled = true;
      if (idleId != null && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId != null) window.clearTimeout(timeoutId);
    };
  }, [authLoading, user?.id, profile?.zip_code, savedZip, hasQuiz, followsKey, topicsKey]);

  useEffect(() => {
    if (authLoading || !user) {
      setStories([]);
      return;
    }
    const follows = {
      politicians: profile?.followed_politicians || [],
      topics: followedTopics,
      donors: profile?.followed_donors || [],
    };
    if (!hasAnyFollows(follows)) {
      setStories([]);
      setFeedLoading(false);
      return;
    }
    let cancelled = false;
    setFeedLoading(true);
    const params = new URLSearchParams();
    if (follows.politicians.length) params.set("follows", follows.politicians.join(","));
    if (follows.topics.length) params.set("topics", follows.topics.join(","));
    if (follows.donors.length) params.set("donors", follows.donors.join(","));
    fetch(`/api/feed/personalized?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setStories(disambiguateShortTitles(data.stories || []));
      })
      .catch(() => {
        if (!cancelled) setFeedError("Something went wrong loading the feed.");
      })
      .finally(() => {
        if (!cancelled) setFeedLoading(false);
      });
    fetch(`/api/feed/mixed?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setMixedExtras({ votes: data.votes || [], news: data.news || [], videos: data.videos || [] });
      })
      .catch(() => {
        if (!cancelled) setMixedExtras({ votes: [], news: [], videos: [] });
      });
    return () => { cancelled = true; };
  }, [authLoading, user?.id, followsKey, topicsKey, (profile?.followed_donors || []).join("|")]);

  const applyZip = (rawZip) => {
    const zip = String(rawZip || "").replace(/\D/g, "").slice(0, 5);
    if (zip.length !== 5) return;
    writeStoredZip(zip);
    setSavedZip(zip);
    setZipDraft(zip);
    if (user) persistZipForUser({ zip, user, supabase });
    requestAnimationFrame(() => {
      (feedAnchor.current || document.getElementById("receipt-feed"))
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  };

  const clearZip = () => {
    try { localStorage.removeItem("throughline_zip"); } catch (_) {}
    setSavedZip("");
    setZipDraft("");
    setDelegation([]);
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{
      transform: "none",
      overflowX: "visible",
      overflowY: "visible",
    }}>
      <SeoHead social={false} />
      <style>{GLOBAL_STYLES}</style>

      <Nav />

      <HeroLanding onZipSubmit={applyZip} />

      <div
        id="receipt-feed"
        ref={feedAnchor}
        style={{
          maxWidth: 600,
          margin: "0 auto",
          paddingTop: 28,
          paddingBottom: "120px",
          paddingLeft: 16,
          paddingRight: 16,
        }}
      >
        <HowItWorks />

        <div style={{ marginBottom: 16 }}>
          <div style={{
            fontFamily: "var(--tl-sans)",
            fontWeight: 800, fontSize: 28, letterSpacing: "0.04em",
            color: C.parchment,
          }}>The receipt feed</div>
          <div style={{
            fontFamily: "var(--tl-sans)",
            fontSize: 15, color: C.parchmentDim, lineHeight: 1.5, marginTop: 4,
          }}>
            Donation and vote, side by side — the newest congressional receipts, with your delegation first.
          </div>
        </div>

        {user && savedZip ? (
          <RepDelegationCards zip={savedZip} reps={delegation} />
        ) : (
          <>
            <DelegationStrip zip={savedZip} reps={delegation} onClear={profile?.zip_code ? null : clearZip} />
            <ZipDelegationForm zip={zipDraft} setZip={setZipDraft} onSave={applyZip} savedZip={savedZip} />
          </>
        )}

        {!user && (
          <section style={{ marginBottom: 28 }}>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 22, color: C.parchment, marginBottom: 8 }}>
              Example throughlines
            </div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchmentDim, lineHeight: 1.5, marginBottom: 10 }}>
              Each card pairs a recorded vote with FEC records. Open the links to check the source.
            </div>
            <div style={{ marginBottom: 14 }}><DonationLegend /></div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {landingStories.map((story) => (
                <ThroughlineStoryCard key={story.id} story={withViewerAlignment(withAttribution(story, attributions), null, null)} />
              ))}
            </div>
          </section>
        )}

        {user && !hasAnyFollows({ politicians: profile?.followed_politicians, topics: followedTopics, donors: profile?.followed_donors }) && (
          <div style={{ textAlign: "center", padding: "36px 16px", marginBottom: 20, border: `1px solid ${C.border}`, borderRadius: 8 }}>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 16, color: C.parchment, marginBottom: 8 }}>
              Follow a few people, committees, or issues
            </div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchmentDim, lineHeight: 1.5, marginBottom: 14 }}>
              Your feed fills in with vote-and-donation stories about what you follow.
            </div>
            <a href="/explore" style={{ color: C.gold, fontFamily: "var(--tl-sans)", fontWeight: 700 }}>Browse politicians</a>
          </div>
        )}

        <FeedDashboard stories={user ? stories : cards.filter((card) => card.type === "receipt").map((card) => eventToStory(card.event, null))} />
        <div style={{ marginBottom: 12 }}><DonationLegend /></div>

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
            fontFamily: "var(--tl-sans)",
            fontSize: 15,
            color: "#a89d88",
            lineHeight: 1.6,
          }}>
            <svg width={32} height={32} viewBox="0 0 24 24" fill="none" stroke="#c9a84c" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 12, display: "block", margin: "0 auto 12px" }}>
              <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
              <line x1="12" y1="9" x2="12" y2="13"/>
              <line x1="12" y1="17" x2="12.01" y2="17"/>
            </svg>
            <div style={{
              fontFamily: "var(--tl-sans)",
              fontSize: 16, fontWeight: 700,
              color: "#e8dfc8", marginBottom: 8,
            }}>Something went wrong</div>
            {feedError}
          </div>
        ) : user && stories.length > 0 ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {interleaveFeed(stories, mixedExtras).map((entry) => (
              entry.kind === "receipt" ? (
              <ThroughlineStoryCard
                key={entry.item.id}
                story={withViewerAlignment(withAttribution(entry.item, attributions), quizScores, feedCardAlignment({
                  how_voted: entry.item.howVoted,
                  dimension: entry.item.dimension,
                  issue_tags: entry.item.issues,
                  politician_id: entry.item.politicianId,
                }, { topics: followedTopics, politicians: profile?.followed_politicians, userScores: quizScores }))}
                onFollowDonor={followDonor}
                followingDonor={isFollowingDonor}
              />
              ) : <MixedFeedCard key={entry.item.id} entry={entry} />
            ))}
          </div>
        ) : user ? null : cards.length === 0 ? (
          // Empty state
          <div style={{
            textAlign: "center",
            padding: "60px 24px",
            fontFamily: "var(--tl-sans)",
            fontSize: 15,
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
              fontFamily: "var(--tl-sans)",
              fontSize: 16, fontWeight: 700,
              color: "#e8dfc8", marginBottom: 8,
            }}>No receipts yet</div>
            Donation-to-vote matches show up here as the congressional record updates.
          </div>
        ) : (
          // Feed cards
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {interleaveFeed(cards, mixedExtras).map((entry, idx) => {
              if (entry.kind === "optional_quiz") return <OptionalQuizCard key="optional-quiz" router={router} />;
              if (entry.kind !== "receipt") return <MixedFeedCard key={entry.item.id} entry={entry} />;
              return (
                <ReceiptFeedCard
                  key={entry.item.id || idx}
                  event={entry.item}
                  userDimensions={quizScores}
                  followedTopics={followedTopics}
                  followedPoliticians={profile?.followed_politicians}
                  attributions={attributions}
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
