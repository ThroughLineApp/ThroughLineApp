/**
 * pages/alerts.jsx
 * ----------------
 * Personalized feed of throughline events — PAC donations cross-referenced
 * with roll-call votes for politicians the user follows.
 *
 * NOTE: requires profiles.alerts_last_seen_at (timestamptz).
 * If missing, run in Supabase SQL Editor:
 *   ALTER TABLE profiles ADD COLUMN alerts_last_seen_at timestamptz;
 */

import { useState, useEffect } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Nav from "../components/Nav";
import supabase from "../lib/supabase";
import { useAuth } from "../lib/auth";
import dasLib from "../lib/das";

const { fecCommitteeUrl, DAS_NOTE } = dasLib;
import { topicsFromProfile } from "../lib/feedUtils";
import { donorDisplayName } from "../lib/donorDisplay";
import { formatDonorNamesClient } from "../lib/formatDonorNamesClient";
import { politicianPhotoUrl } from "../lib/politicianPhoto";
import ThroughlineStoryCard, { DonationLegend } from "../components/ThroughlineStoryCard";
import voteTitle from "../lib/voteTitle";
import billTitleView from "../lib/billTitleView";

const { splitVoteTitle } = voteTitle;
const { disambiguateShortTitles } = billTitleView;

function alertStory(event) {
  const pacId = /^C\d{8}$/i.test(event.donor_name || "") ? String(event.donor_name).toUpperCase() : null;
  const titles = splitVoteTitle({
    rawName: event.bill_name,
    enriched: event.bill_name_enriched,
    billId: event.bill_id,
  });
  return {
    id: event.id,
    kind: "throughline",
    politicianId: event.politician_id || null,
    politicianName: event.name || "Member of Congress",
    politicianSlug: event.slug,
    bioguideId: event.bioguide_id,
    state: event.state,
    billName: event.short_title || titles.shortTitle,
    shortTitle: event.short_title || titles.shortTitle,
    officialTitle: titles.officialTitle || event.bill_name_enriched || null,
    proceduralStep: titles.proceduralStep,
    voteQuestion: event.bill_name,
    bill_id: event.bill_id || null,
    voteDate: event.vote_date,
    howVoted: event.how_voted,
    donorInterestVote: event.donor_interest_vote || null,
    donorInterestSide: event.donor_interest_side || null,
    issues: event.issue_tags?.length ? event.issue_tags : (event.dimension ? [event.dimension] : []),
    donors: [{
      pacId,
      name: donorDisplayName(event),
      amount: event.donation_amount,
      date: event.donation_date,
      fecUrl: pacId ? `https://www.fec.gov/data/committee/${pacId}/` : null,
      donationKind: event.donation_kind || "pac",
      causeLabel: event.donor_industry || null,
    }],
    donorShare: event.donor_share ?? null,
    detailHref: event.id ? `/receipt/${event.id}` : null,
    voteUrl: event.source_url || null,
    billUrl: event.bill_link || null,
  };
}

// ── Constants ─────────────────────────────────────────────────────────────────

const DIM_COLORS = {
  economic:    "#c9a84c",
  healthcare:  "#c94c78",
  climate:     "#4ca87c",
  criminal:    "#c94c4c",
  immigration: "#4c78c9",
  foreign:     "#7c4cc9",
  education:   "#c98e4c",
  freedom:     "#4cc9c9",
  guns:        "#c94c4c",
  housing:     "#78c94c",
  tech:        "#4c8ec9",
  voting:      "#c94c9e",
};

const DIM_LABELS = {
  economic:    "ECONOMIC POLICY",
  healthcare:  "HEALTHCARE",
  climate:     "CLIMATE",
  criminal:    "CRIMINAL JUSTICE",
  immigration: "IMMIGRATION",
  foreign:     "FOREIGN POLICY",
  education:   "EDUCATION",
  freedom:     "CIVIL LIBERTIES",
  guns:        "GUN POLICY",
  housing:     "HOUSING",
  tech:        "TECH & PRIVACY",
  voting:      "VOTING RIGHTS",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatAmount(amount) {
  if (amount == null) return "—";
  if (amount >= 1_000_000) return `$${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000)     return `$${Math.round(amount / 1_000)}K`;
  return `$${Number(amount).toLocaleString()}`;
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  // Append noon UTC to prevent timezone-shift off-by-one
  const d = new Date(dateStr.length === 10 ? dateStr + "T12:00:00Z" : dateStr);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function partyColor(party) {
  if (party === "D") return "#4c78c9";
  if (party === "R") return "#c94c4c";
  return "#8e4cc9";
}

function getInitials(name) {
  if (!name) return "?";
  return name.split(/\s+/).map(w => w[0]).filter(Boolean).join("").slice(0, 2).toUpperCase();
}

function getPacDomain(pacName) {
  if (!pacName) return null;
  return pacName.toLowerCase().replace(/[^a-z0-9\s]/g, "").trim().replace(/\s+/g, "") + ".com";
}

// ── Sub-components ────────────────────────────────────────────────────────────

function PacLogo({ pacName, size = 36 }) {
  const [failed, setFailed] = useState(false);
  const domain   = getPacDomain(pacName);
  const initials = getInitials(pacName);

  if (failed || !domain) {
    return (
      <div style={{
        width: size, height: size, borderRadius: "50%",
        background: "#1e2130",
        border: "1.5px solid rgba(201,168,76,0.2)",
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "var(--tl-sans)",
        fontSize: 11, color: "#c9a84c",
        flexShrink: 0, letterSpacing: "0.03em",
      }}>
        {initials || "?"}
      </div>
    );
  }

  return (
    <img
      src={`https://logo.clearbit.com/${domain}`}
      onError={() => setFailed(true)}
      style={{
        width: size, height: size, borderRadius: "50%",
        border: "1.5px solid rgba(201,168,76,0.15)",
        objectFit: "contain", background: "#fff",
        flexShrink: 0,
      }}
      alt={pacName || ""}
    />
  );
}

function PolPhoto({ bioguideId, wikipediaPhotoUrl, name, party, size = 44 }) {
  const sources = [
    politicianPhotoUrl({ wikipediaPhotoUrl, bioguideId }),
    politicianPhotoUrl({ bioguideId }),
  ].filter((src, index, list) => src && list.indexOf(src) === index);
  const [sourceIdx, setSourceIdx] = useState(0);
  const src = sources[sourceIdx] || null;

  if (!src) {
    return (
      <div style={{
        width: size, height: size, borderRadius: "50%",
        background: partyColor(party),
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "var(--tl-sans)",
        fontSize: 14, color: "#fff",
        flexShrink: 0,
      }}>
        {getInitials(name)}
      </div>
    );
  }

  return (
    <img
      src={src}
      onError={() => setSourceIdx((idx) => idx + 1)}
      style={{
        width: size, height: size, borderRadius: "50%",
        objectFit: "cover", objectPosition: "center top",
        flexShrink: 0,
      }}
      alt={name || ""}
    />
  );
}

export default function AlertsPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading, requireAuth } = useAuth();

  const [events,         setEvents]         = useState([]);
  const [loading,        setLoading]        = useState(true);
  const [activeFilter,   setActiveFilter]   = useState("all");
  const [alertsLastSeen, setAlertsLastSeen] = useState(null);

  const followedPols   = profile?.followed_politicians || [];
  const followedIssues = topicsFromProfile(profile);
  const hasFollowedPols = followedPols.length > 0;

  // ── Fetch events ───────────────────────────────────────────────────────────
  useEffect(() => {
    if (authLoading) return;
    fetchAlerts();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authLoading, user?.id, followedPols.join(",")]);

  // ── Mark alerts as seen (1 s delay so isUnread comparison runs first) ─────
  useEffect(() => {
    if (!user) return;
    const timer = setTimeout(async () => {
      await supabase
        .from("profiles")
        .update({ alerts_last_seen_at: new Date().toISOString() })
        .eq("id", user.id);
    }, 1000);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  async function fetchAlerts() {
    setLoading(true);

    // Capture last-seen before the 1-s timer updates it
    const lastSeen = profile?.alerts_last_seen_at || null;
    setAlertsLastSeen(lastSeen);

    try {
      let cardsQuery = supabase
        .from("matched_feed_cards")
        .select("event_id, politician_id, vote_date, issue_tags, payload")
        .order("vote_date", { ascending: false })
        .limit(user && (hasFollowedPols || followedIssues.length) ? 80 : 20);

      const { data: cardRows, error: cardsError } = await cardsQuery;
      if (cardsError) throw cardsError;
      const formatted = await formatDonorNamesClient((cardRows || []).map((row) => row.payload?.donor_name));

      const flat = (cardRows || []).map((row) => {
        const payload = row.payload || {};
        return {
          id: payload.id || row.event_id,
          politician_id: row.politician_id || payload.politician_id,
          donor_name: payload.donor_pac_id || payload.donor_name,
          donor_pac_name: formatted[payload.donor_name] || payload.donor_name,
          donor_industry: payload.cause_label || payload.industry || payload.donor_industry,
          donation_amount: payload.donation_amount,
          donation_date: payload.donation_date,
          bill_name: payload.vote_question || payload.bill_name,
          bill_name_enriched: payload.bill_title,
          short_title: payload.short_title,
          bill_id: payload.bill_id,
          bill_link: payload.bill_link,
          source_url: payload.source_url,
          vote_date: payload.vote_date || row.vote_date,
          days_between: payload.days_between,
          how_voted: payload.how_voted,
          dimension: payload.dimension || (row.issue_tags || [])[0] || null,
          issue_tags: row.issue_tags || payload.issue_tags || [],
          donor_interest_vote: payload.donor_interest_vote || null,
          donor_interest_side: payload.donor_interest_side || null,
          name: payload.politician_name || null,
          state: payload.politician_state || null,
          bioguide_id: payload.politician_bioguide_id || null,
          wikipedia_photo_url: payload.wikipedia_photo_url || null,
          slug: payload.politician_slug || null,
          donation_kind: payload.donation_kind || "pac",
          donor_share: payload.donor_share ?? null,
        };
      }).filter((event) => {
        if (!user) return true;
        if (hasFollowedPols && followedPols.includes(event.politician_id)) return true;
        if (followedIssues.length && (event.issue_tags || []).some((tag) => followedIssues.includes(tag))) return true;
        return !hasFollowedPols && !followedIssues.length;
      });

      setEvents(flat);
    } catch (err) {
      console.error("fetchAlerts error:", err);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  }

  // ── Client-side filter ─────────────────────────────────────────────────────
  const filteredEvents = events.filter(e => {
    if (activeFilter === "all")       return true;
    if (activeFilter === "following") return user && followedPols.includes(e.politician_id);
    return e.dimension === activeFilter || (e.issue_tags || []).includes(activeFilter);
  });

  const isUnread = (event) => {
    if (!alertsLastSeen) return true;
    return new Date(event.vote_date) > new Date(alertsLastSeen);
  };

  const unreadCount = loading ? 0 : events.filter(isUnread).length;

  // Issue filter pills — only dimensions the user follows that have a label
  const issuePills = followedIssues.filter(i => DIM_LABELS[i]);

  const navigate = (href) => router.push(href);

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <>
      <Head>
        <title>Alerts — Throughline</title>
      </Head>

      <div style={{ background: "#0a0b0d", minHeight: "100vh" }}>
        <Nav />

        {/* ── Sticky page header ── */}
        <div style={{
          position: "sticky",
          top: 50,
          zIndex: 90,
          background: "#0a0b0d",
          borderBottom: "1px solid rgba(201,168,76,0.15)",
          height: 52,
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "0 16px",
          maxWidth: 720,
          margin: "0 auto",
          width: "100%",
          boxSizing: "border-box",
        }}>
          <span style={{
            fontFamily: "var(--tl-sans)",
            fontSize: 20, color: "#c9a84c", letterSpacing: "0.2em",
          }}>ALERTS</span>
          {unreadCount > 0 && (
            <span style={{
              fontFamily: "var(--tl-sans)",
              fontSize: 13, color: "#0a0b0d",
              background: "#c9a84c",
              borderRadius: 12, padding: "2px 10px",
              letterSpacing: "0.05em",
            }}>
              {unreadCount > 99 ? "99+" : unreadCount} NEW
            </span>
          )}
        </div>

        {/* ── Content ── */}
        <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px" }}>

          {/* Gold separator */}
          <div style={{ height: 1, background: "rgba(201,168,76,0.15)", marginBottom: 12 }} />

          {/* Filter pills */}
          <div style={{
            display: "flex", gap: 8,
            overflowX: "auto", paddingBottom: 12,
            scrollbarWidth: "none", msOverflowStyle: "none",
          }}>
            {["all", ...(hasFollowedPols ? ["following"] : []), ...issuePills].map(pill => {
              const isActive = activeFilter === pill;
              const label = pill === "all"       ? "All"
                : pill === "following" ? "Following"
                : DIM_LABELS[pill]    || pill;
              return (
                <button
                  key={pill}
                  onClick={() => setActiveFilter(pill)}
                  style={{
                    flexShrink: 0,
                    fontFamily: "var(--tl-sans)", fontSize: 12,
                    padding: "5px 14px", borderRadius: 20,
                    border: `1px solid ${isActive ? "#c9a84c" : "rgba(201,168,76,0.4)"}`,
                    background: isActive ? "#c9a84c" : "transparent",
                    color: isActive ? "#0a0b0d" : "#c9a84c",
                    cursor: "pointer", whiteSpace: "nowrap",
                  }}
                >{label}</button>
              );
            })}
          </div>

          {/* Logged-out banner */}
          {!user && !authLoading && (
            <div style={{
              background: "#13151f",
              border: "1px solid rgba(201,168,76,0.2)",
              borderRadius: 4, padding: "14px 16px", marginBottom: 16,
              fontFamily: "var(--tl-sans)", fontSize: 15, color: "#e8dfc8",
              lineHeight: 1.5,
            }}>
              You&apos;re seeing recent activity across all politicians.
              Sign in to follow the ones you care about.{" "}
              <button
                onClick={() => requireAuth("Sign in to personalize your alerts.")}
                style={{
                  color: "#c9a84c", background: "none", border: "none",
                  cursor: "pointer", fontSize: 13, fontFamily: "var(--tl-sans)", padding: 0,
                }}
              >Sign in →</button>
            </div>
          )}


          {/* Loading */}
          {(loading || authLoading) && (
            <div style={{
              textAlign: "center", padding: "60px 0",
              fontFamily: "var(--tl-sans)", fontSize: 13, color: "#a89d88",
            }}>Loading…</div>
          )}

          {/* Empty states */}
          {!loading && !authLoading && filteredEvents.length === 0 && (
            !user ? (
              <div style={{ textAlign: "center", padding: "80px 16px" }}>
                <div style={{ fontSize: 40, marginBottom: 16 }}>🔔</div>
                <div style={{
                  fontFamily: "var(--tl-sans)", fontStyle: "italic",
                  fontSize: 18, color: "#e8dfc8", marginBottom: 10,
                }}>
                  Sign in to follow politicians and get personalized alerts.
                </div>
                <div style={{ display: "flex", gap: 10, justifyContent: "center", marginTop: 20 }}>
                  <button
                    onClick={() => requireAuth()}
                    style={{
                      fontFamily: "var(--tl-sans)",
                      fontSize: 14, letterSpacing: "0.1em",
                      background: "#c9a84c", color: "#0a0b0d",
                      border: "none", borderRadius: 4,
                      padding: "10px 24px", cursor: "pointer",
                    }}
                  >SIGN IN</button>
                  <button
                    onClick={() => navigate("/quiz")}
                    style={{
                      fontFamily: "var(--tl-sans)",
                      fontSize: 14, letterSpacing: "0.1em",
                      background: "transparent", color: "#c9a84c",
                      border: "1px solid #c9a84c", borderRadius: 4,
                      padding: "10px 24px", cursor: "pointer",
                    }}
                  >OPTIONAL QUIZ</button>
                </div>
              </div>
            ) : !hasFollowedPols ? (
              <div style={{
                textAlign: "center", padding: "60px 0",
                fontFamily: "var(--tl-sans)", fontSize: 13, color: "#a89d88",
              }}>No recent activity found.</div>
            ) : (
              <div style={{
                textAlign: "center", padding: "60px 0",
                fontFamily: "var(--tl-sans)", fontSize: 13, color: "#a89d88",
              }}>No alerts match this filter yet.</div>
            )
          )}

          {/* Cards feed */}
          {!loading && !authLoading && filteredEvents.length > 0 && (
            <div style={{ paddingBottom: 80 }}>
              <div style={{ margin: "12px 0 16px" }}><DonationLegend /></div>
              {disambiguateShortTitles(filteredEvents.map(alertStory)).map((story, idx) => (
                <div key={story.id || idx} style={{ marginBottom: 14 }}>
                  {isUnread(filteredEvents[idx]) ? (
                    <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: "#c9a84c", marginBottom: 6 }}>New alert</div>
                  ) : null}
                  <ThroughlineStoryCard story={story} detailHref={story.id ? `/receipt/${story.id}` : null} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
