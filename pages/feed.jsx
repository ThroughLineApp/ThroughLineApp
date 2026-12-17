import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/router";
import supabase from "../lib/supabase";
import Nav from "../components/Nav";
import ReceiptCard from "../components/ReceiptCard";
import QuizNudgeCard from "../components/QuizNudgeCard";
import BeliefQuestionCard from "../components/BeliefQuestionCard";
import LivingBeliefCard from "../components/LivingBeliefCard";
import { formatAmountFull, formatAmount, zipToState, partyColor, dasColor, DIMENSION_LABELS, DIMENSION_COLORS, topicsFromProfile, mergeFeedPages } from "../lib/feedUtils";
import { useAuth } from "../lib/auth";
import SeoHead from "../components/SeoHead";

// ── Design tokens ─────────────────────────────────────────────────────────────
const T = {
  bg: "#0A0B0D",
  surface: "#111318",
  surface2: "#181C22",
  gold: "#C9A84C",
  text: "#F0ECE4",
  text2: "#9A9488",
  red: "#E05C4B",
  green: "#4CAF7D",
  blue: "#5B9CF6",
  purple: "#9B8FF5",
  teal: "#2DD4BF",
  border: "rgba(255,255,255,0.08)",
  goldBorder: "rgba(201,168,76,0.25)",
};


// ── Main Feed Page ─────────────────────────────────────────────────────────────
export default function FeedPage() {
  const router = useRouter();
  const { user, profile, loading: authLoading, followIssue, unfollowIssue, requireAuth, openAuthModal } = useAuth();
  const followedTopics = topicsFromProfile(profile);
  const topicsKey = followedTopics.join("|");
  const [topicMode, setTopicMode] = useState("all");
  const topicDefaulted = useRef(false);

  const [landingDone, setLandingDone] = useState(false);
  const [receipts, setReceipts] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const [zip, setZip] = useState("");
  const [savedZip, setSavedZip] = useState(null);
  const [followedInSession, setFollowedInSession] = useState({});
  const [signupPrompt, setSignupPrompt] = useState(null); // { trigger, message }
  const [upcomingEvents, setUpcomingEvents] = useState([]);

  const sentinelRef = useRef(null);
  const epochRef = useRef(0);
  const inFlightRef = useRef(false);

  // ── Fetch upcoming events strip (next 7 days) ─────────────────────────────
  useEffect(() => {
    const now = new Date();
    const in7 = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    supabase
      .from("events")
      .select("id, title, event_type, event_date")
      .eq("is_visible", true)
      .gte("event_date", now.toISOString())
      .lte("event_date", in7.toISOString())
      .or("flag_count.is.null,flag_count.lt.5")
      .order("event_date", { ascending: true })
      .limit(10)
      .then(({ data }) => { if (data?.length) setUpcomingEvents(data); });
  }, []);

  // ── Load zip from localStorage ────────────────────────────────────────────
  useEffect(() => {
    try {
      const stored = localStorage.getItem("throughline_zip");
      if (stored) setSavedZip(stored);
    } catch (_) {}

    // Check if user has already seen landing cards
    try {
      const seen = localStorage.getItem("throughline_landing_seen");
      if (seen) setLandingDone(true);
    } catch (_) {}
  }, []);

  // ── Fetch receipts ────────────────────────────────────────────────────────
  const fetchReceipts = useCallback(async (pageNum) => {
    if (pageNum > 0 && inFlightRef.current) return;
    const myEpoch = pageNum === 0 ? ++epochRef.current : epochRef.current;
    inFlightRef.current = true;
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(pageNum) });
      if (savedZip) {
        const st = zipToState(savedZip);
        if (st && st !== "AA") params.set("state", st);
      }
      if (user && profile?.followed_politicians?.length > 0) {
        params.set("follows", profile.followed_politicians.join(","));
      }
      if (topicMode === "following" && followedTopics.length > 0) {
        params.set("topicMode", "following");
        params.set("topics", followedTopics.join(","));
      }

      const res = await fetch(`/api/feed?${params.toString()}`);
      const data = await res.json();
      if (myEpoch !== epochRef.current) return;

      const newReceipts = data.events || [];
      setReceipts(prev => mergeFeedPages(pageNum === 0 ? [] : prev, newReceipts));
      setHasMore(Boolean(data.hasMore) && newReceipts.length > 0);
    } catch {
      if (myEpoch !== epochRef.current) return;
      if (pageNum === 0) setReceipts([]);
      setHasMore(false);
    } finally {
      if (myEpoch === epochRef.current) {
        inFlightRef.current = false;
        setLoading(false);
      }
    }
  }, [savedZip, user, profile, topicMode, topicsKey]);

  useEffect(() => {
    if (authLoading) return;
    if (!user || followedTopics.length === 0) {
      setTopicMode("all");
      topicDefaulted.current = false;
      return;
    }
    if (!topicDefaulted.current) {
      setTopicMode("following");
      topicDefaulted.current = true;
    }
  }, [authLoading, user?.id, topicsKey]);

  useEffect(() => {
    if (!landingDone || authLoading) return;
    setPage(0);
    fetchReceipts(0);
  }, [landingDone, savedZip, user?.id, topicMode, topicsKey, authLoading]);

  // ── Infinite scroll ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!landingDone) return;
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && hasMore && !loading) {
          const nextPage = page + 1;
          setPage(nextPage);
          fetchReceipts(nextPage);
        }
      },
      { rootMargin: "200px" }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, loading, page, fetchReceipts, landingDone]);

  // ── Action handlers ───────────────────────────────────────────────────────
  const handleSave = (event) => {
    if (!user) {
      setSignupPrompt({
        trigger: "save",
        message: `Receipt saved. We'll notify you when ${event.politician_name} votes on ${DIMENSION_LABELS[event.dimension] || "related"} bills.`,
      });
    }
  };

  const handleShare = (event) => {
    const text = `${event.politician_name} received ${formatAmountFull(event.donation_amount)} from ${event.donor_name}, then voted ${event.how_voted} on ${event.bill_name}. See the receipt: ${window.location.origin}/politician/${event.politician_slug || ""}`;
    navigator.clipboard?.writeText(text).catch(() => {});
  };

  const handleCallScript = (event) => {
    if (!user) {
      setSignupPrompt({
        trigger: "call",
        message: `Call script ready — personalized to ${event.politician_name}'s vote on ${event.bill_name}.`,
      });
    }
  };

  // ── Landing done → start feed ─────────────────────────────────────────────
  const handleLandingComplete = () => {
    try { localStorage.setItem("throughline_landing_seen", "1"); } catch (_) {}
    setLandingDone(true);
  };

  // ── Insert belief questions every 10 cards + quiz nudge for logged-out ────
  const nudgedFeed = useMemo(() => {
    if (!receipts.length) return [];
    if (authLoading) return receipts;
    const cards = [...receipts];
    if (user) {
      // Daily questions at 0, 10, 20... Living Beliefs at 5, 15, 25...
      const inserts = [];
      let receiptCount = 0;
      for (let i = 0; i < cards.length; i++) {
        if (receiptCount === 0 || receiptCount % 10 === 0) {
          inserts.push({ i, type: "belief_question" });
        }
        if (receiptCount % 10 === 5) {
          inserts.push({ i, type: "living_belief" });
        }
        receiptCount++;
      }
      inserts.sort((a, b) => b.i - a.i);
      for (const item of inserts) {
        cards.splice(item.i, 0, {
          __type: item.type,
          id: `${item.type}-${item.i}`,
        });
      }
    } else {
      cards.splice(4, 0, { __type: "quiz_nudge", id: "quiz-nudge" });
    }
    return cards;
  }, [receipts, user?.id, authLoading]);

  // ═══════════════════════════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div style={{ minHeight: "100vh", background: T.bg, color: T.text, fontFamily: "'Figtree', sans-serif" }}>
      <SeoHead social={false} />

      <Nav />

      {/* ── Landing sequence OR feed ─────────────────────────────────────── */}
      {!landingDone ? (
        <LandingSequence
          onComplete={handleLandingComplete}
          zip={zip}
          setZip={setZip}
          onZipSave={(z) => {
            setSavedZip(z);
            try { localStorage.setItem("throughline_zip", z); } catch (_) {}
          }}
          followedInSession={followedInSession}
          onFollow={(name) => setFollowedInSession(prev => ({ ...prev, [name]: true }))}
          followedTopics={followedTopics}
          onToggleTopic={async (key, shouldFollow) => {
            if (!user) {
              requireAuth("Sign in to follow topics and shape your feed.");
              return false;
            }
            return shouldFollow ? followIssue(key) : unfollowIssue(key);
          }}
          onSignupPrompt={setSignupPrompt}
        />
      ) : (
        <div style={{ maxWidth: 600, margin: "0 auto", padding: "16px 20px 80px" }}>

          {/* State 2: rep strip */}
          {savedZip && <RepStrip zip={savedZip} />}

          {/* Feed header */}
          <div style={{ marginBottom: 20 }}>
            <div style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontWeight: 900,
              fontSize: 22,
              color: T.text,
              marginBottom: 4,
            }}>The Receipt Feed</div>
            <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: T.text2 }}>
              {topicMode === "following" && followedTopics.length > 0 && profile?.followed_politicians?.length > 0
                ? "Newest votes from people you follow, plus receipts in the topics you follow"
                : topicMode === "following" && followedTopics.length > 0
                ? "Receipts in the topics you follow"
                : user && profile?.followed_politicians?.length > 0
                ? "People you follow — newest votes first"
                : savedZip
                ? "Recent congressional receipts — your delegation first"
                : "Recent congressional receipts — newest votes first"}
            </div>
            {user && followedTopics.length > 0 && (
              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                {[
                  { id: "following", label: "Following" },
                  { id: "all", label: "All" },
                ].map(choice => {
                  const active = topicMode === choice.id;
                  return (
                    <button
                      key={choice.id}
                      onClick={() => setTopicMode(choice.id)}
                      style={{
                        fontFamily: "'Figtree', sans-serif",
                        fontSize: 13,
                        fontWeight: active ? 700 : 400,
                        color: active ? "#0A0B0D" : T.text2,
                        background: active ? T.gold : "transparent",
                        border: `1px solid ${active ? T.gold : T.border}`,
                        borderRadius: 20,
                        padding: "6px 14px",
                        cursor: "pointer",
                      }}
                    >
                      {choice.label}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Upcoming events strip */}
          {upcomingEvents.length > 0 && (
            <UpcomingEventsStrip events={upcomingEvents} />
          )}

          {/* Cards */}
          {nudgedFeed.map((item) => {
            if (item.__type === "belief_question") {
              return (
                <div key={item.id} style={{ marginBottom: 16 }}>
                  <BeliefQuestionCard user={user} profile={profile} />
                </div>
              );
            }
            if (item.__type === "living_belief") {
              return (
                <div key={item.id} style={{ marginBottom: 16 }}>
                  <LivingBeliefCard user={user} />
                </div>
              );
            }
            if (item.__type === "quiz_nudge") {
              return <QuizNudgeCard key={item.id} />;
            }
            return (
              <ReceiptCard
                key={item.id}
                event={item}
                onSave={handleSave}
                onShare={handleShare}
                onCallScript={handleCallScript}
                isMyRep={!!(profile?.my_reps?.includes(item.politician_bioguide_id))}
              />
            );
          })}

          {/* Loading */}
          {loading && (
            <div style={{ textAlign: "center", padding: "24px 0", color: T.text2, fontFamily: "'Figtree', sans-serif", fontSize: 13 }}>
              Loading receipts…
            </div>
          )}

          {/* Scroll sentinel */}
          <div ref={sentinelRef} style={{ height: 1 }} />

          {/* End state */}
          {!loading && receipts.length === 0 && (
            <div style={{
              textAlign: "center", padding: "32px 16px",
              fontFamily: "'Figtree', sans-serif", fontSize: 14, color: T.text2,
              lineHeight: 1.6,
            }}>
              {topicMode === "following" && followedTopics.length > 0 && profile?.followed_politicians?.length > 0
                ? "No receipts from the people or topics you follow yet. Switch to All to see every topic from people you follow."
                : topicMode === "following" && followedTopics.length > 0
                ? "No receipts in the topics you follow yet. Switch to All to see the full feed."
                : "Not enough data yet. Receipts show up here when a donation is matched to a vote."}
            </div>
          )}

          {!hasMore && !loading && receipts.length > 0 && (
            <div style={{
              textAlign: "center", padding: "32px 0",
              fontFamily: "'Figtree', sans-serif", fontSize: 13, color: T.text2,
              fontStyle: "italic",
            }}>
              You've seen all receipts. More data added as pipeline runs.
            </div>
          )}
        </div>
      )}

      {/* ── Sign-up prompt overlay ───────────────────────────────────────── */}
      {signupPrompt && (
        <SignupSheet
          trigger={signupPrompt.trigger}
          message={signupPrompt.message}
          onClose={() => setSignupPrompt(null)}
          onSignUp={() => {
            const prompt = signupPrompt?.message || null;
            setSignupPrompt(null);
            openAuthModal("signup", prompt);
          }}
          onSignIn={() => {
            const prompt = signupPrompt?.message || null;
            setSignupPrompt(null);
            openAuthModal("signin", prompt);
          }}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// LANDING SEQUENCE — 10 cards
// ═══════════════════════════════════════════════════════════════════════════════

function LandingSequence({ onComplete, zip, setZip, onZipSave, followedInSession, onFollow, followedTopics, onToggleTopic, onSignupPrompt }) {
  const [activeCard, setActiveCard] = useState(0);
  const scrollRef = useRef(null);
  const touchStartX = useRef(null);

  const TOTAL = 10;

  const goNext = () => {
    if (activeCard < TOTAL - 1) {
      setActiveCard(prev => prev + 1);
      scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    } else {
      onComplete();
    }
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    if (dx < -50) goNext();
    else if (dx > 50 && activeCard > 0) setActiveCard(prev => prev - 1);
    touchStartX.current = null;
  };

  const cards = [
    <Card1NASCARJacket key="c1" onNext={goNext} />,
    <Card2StockTracker key="c2" onNext={goNext} />,
    <Card3Massie key="c3" onNext={goNext} />,
    <Card4Pelosi key="c4" onNext={goNext} />,
    <Card5Explainer key="c5" onNext={goNext} />,
    <Card6Quiz key="c6" onNext={goNext} />,
    <Card7Local key="c7" onNext={goNext} zip={zip} setZip={setZip} onZipSave={onZipSave} />,
    <Card8Follow key="c8" onNext={goNext} followedInSession={followedInSession} onFollow={onFollow} />,
    <Card9Issues key="c9" onNext={goNext} followedTopics={followedTopics} onToggleTopic={onToggleTopic} />,
    <Card10Signin key="c10" onNext={onComplete} onSignup={onSignupPrompt} />,
  ];

  return (
    <div ref={scrollRef} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd} style={{ maxWidth: 600, margin: "0 auto", padding: "16px 20px 80px" }}>
      {/* Progress dots */}
      <div style={{ display: "flex", gap: 4, justifyContent: "center", marginBottom: 20 }}>
        {Array.from({ length: TOTAL }).map((_, i) => (
          <div key={i} style={{
            width: i === activeCard ? 20 : 6,
            height: 6,
            borderRadius: 3,
            background: i <= activeCard ? T.gold : T.border,
            transition: "all 0.3s ease",
          }} />
        ))}
      </div>

      {/* Skip link */}
      <div style={{ textAlign: "right", marginBottom: 8 }}>
        <button onClick={onComplete} style={{
          background: "none", border: "none",
          fontFamily: "'Figtree', sans-serif", fontSize: 12, color: T.text2, cursor: "pointer",
        }}>
          Skip to feed →
        </button>
      </div>

      {/* Current card */}
      {cards[activeCard]}
    </div>
  );
}

// ── Card 1: The NASCAR Jacket ────────────────────────────────────────────────
function Card1NASCARJacket({ onNext }) {
  const router = useRouter();
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    setIsMobile(window.innerWidth < 768);
  }, []);

  // ── Mobile: full-screen video splash ──────────────────────────────────────
  if (isMobile) {
    return (
      <div style={{
        position: "fixed",
        top: 0, left: 0,
        width: "100vw",
        height: "100dvh",
        zIndex: 1000,
        overflow: "hidden",
        background: "#000",
      }}>
        {/* Full-screen video */}
        <video
          src="/videos/landing_card_1.mp4"
          autoPlay
          muted
          loop
          playsInline
          style={{
            position: "absolute", top: 0, left: 0,
            width: "100%", height: "100%",
            objectFit: "cover",
          }}
        />

        {/* Scrim — improves text legibility over video */}
        <div style={{
          position: "absolute", inset: 0,
          background: "linear-gradient(to bottom, rgba(0,0,0,0.45) 0%, transparent 40%, rgba(0,0,0,0.65) 100%)",
        }} />

        {/* Skip — top right */}
        <button
          onClick={onNext}
          style={{
            position: "absolute", top: 16, right: 16, zIndex: 10,
            background: "transparent", border: "none",
            color: T.text2, fontFamily: "'Figtree', sans-serif", fontSize: 13,
            cursor: "pointer", padding: "8px 12px",
            textShadow: "0 1px 4px rgba(0,0,0,0.8)",
          }}>Skip</button>

        {/* THROUGHLINE logo — top center */}
        <div style={{
          position: "absolute", top: 20, left: 0, right: 0, zIndex: 10,
          textAlign: "center",
          fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
          fontSize: 20, color: T.gold, letterSpacing: "0.08em",
          textShadow: "0 1px 8px rgba(0,0,0,0.9)",
        }}>THROUGHLINE</div>

        {/* Bottom section: tagline + three buttons */}
        <div style={{
          position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 10,
          padding: "0 24px 52px",
          display: "flex", flexDirection: "column", gap: 12,
        }}>
          {/* Tagline */}
          <div style={{
            textAlign: "center",
            fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
            fontSize: 16, color: T.gold, letterSpacing: "0.04em",
            textShadow: "0 1px 8px rgba(0,0,0,0.9)",
            marginBottom: 4,
          }}>Every vote has a price. We show you the receipt.</div>

          {/* Primary CTA */}
          <button onClick={onNext} style={{
            width: "100%", padding: "16px",
            background: T.gold, border: "none", borderRadius: 12,
            fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
            fontSize: 15, color: T.bg,
            cursor: "pointer", letterSpacing: "0.02em",
          }}>See the Receipts →</button>

          {/* Secondary CTAs */}
          <button onClick={() => router.push('/quiz')} style={{
            width: "100%", padding: "14px",
            background: "transparent",
            border: `1px solid ${T.gold}88`, borderRadius: 12,
            fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
            fontSize: 15, color: T.gold,
            cursor: "pointer", letterSpacing: "0.02em",
          }}>Take the Quiz →</button>

          <button onClick={() => router.push('/explore')} style={{
            width: "100%", padding: "14px",
            background: "transparent",
            border: `1px solid ${T.border}`, borderRadius: 12,
            fontFamily: "'Figtree', sans-serif", fontWeight: 700,
            fontSize: 15, color: T.text2,
            cursor: "pointer",
          }}>Browse Politicians →</button>
        </div>
      </div>
    );
  }

  // ── Desktop: unchanged ────────────────────────────────────────────────────
  return (
    <div style={{
      background: T.surface,
      border: `0.5px solid ${T.border}`,
      borderRadius: 16,
      marginBottom: 16,
      overflow: "hidden",
    }}>
      {/* Video container — fixed height, full width */}
      <div style={{ position: "relative", width: "100%", height: 520 }}>
        <video
          src="/videos/landing_card_1.mp4"
          autoPlay
          muted
          loop
          playsInline
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />

        {/* Throughline logo — top left */}
        <div style={{
          position: "absolute", top: 16, left: 16,
          fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
          fontSize: 18, color: T.gold, letterSpacing: "0.08em",
          textShadow: "0 1px 6px rgba(0,0,0,0.8)",
        }}>THROUGHLINE</div>

        {/* Tagline — centered bottom */}
        <div style={{
          position: "absolute", bottom: 16, left: 0, right: 0,
          textAlign: "center",
          fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
          fontSize: 16, color: T.gold, letterSpacing: "0.04em",
          textShadow: "0 1px 8px rgba(0,0,0,0.9)",
          padding: "0 16px",
        }}>Every vote has a price. We show you the receipt.</div>
      </div>

      {/* Next button */}
      <div style={{ padding: "16px 24px 24px" }}>
        <NextButton onClick={onNext} label="Show me the receipts →" />
      </div>
    </div>
  );
}

// ── Card 2: Congressional Stock Tracker ─────────────────────────────────────
function Card2StockTracker({ onNext }) {
  const stocks = [
    { name: "Pelosi", party: "D" },
    { name: "McConnell", party: "R" },
    { name: "Massie", party: "R" },
    { name: "Warren", party: "D" },
  ];

  return (
    <LandingCard>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.text2, letterSpacing: "0.1em", marginBottom: 8 }}>CONGRESSIONAL FINANCES</div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 900,
          fontSize: 26,
          color: T.text,
          lineHeight: 1.2,
          marginBottom: 8,
        }}>The numbers that make everyone angry</div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: T.text2 }}>
          Not enough data yet to show a stock or PAC figure. Both parties. We only show a number that comes from a public record.
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 24 }}>
        {stocks.map((s, i) => (
          <div key={i} style={{
            background: T.surface2,
            border: `0.5px solid ${T.border}`,
            borderRadius: 10,
            padding: "14px 16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{
                width: 36, height: 36,
                borderRadius: "50%",
                background: partyColor(s.party) + "22",
                border: `1.5px solid ${partyColor(s.party)}44`,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
                fontSize: 12, color: partyColor(s.party),
              }}>{s.name[0]}</div>
              <div>
                <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 14, color: T.text }}>{s.name}</div>
                <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.text2 }}>Not enough data yet</div>
              </div>
            </div>
            <div style={{
              fontFamily: "'Barlow Condensed', sans-serif",
              fontWeight: 900,
              fontSize: 18,
              color: T.text2,
            }}>—</div>
          </div>
        ))}
      </div>

      <div style={{
        background: T.gold + "12",
        border: `0.5px solid ${T.goldBorder}`,
        borderRadius: 8,
        padding: "10px 14px",
        fontFamily: "'Figtree', sans-serif",
        fontSize: 12,
        color: T.text2,
        marginBottom: 24,
        lineHeight: 1.5,
      }}>
        Not left. Not right. Throughline tracks the money on both sides — and lets you decide what it means.
      </div>

      <NextButton onClick={onNext} label="Next →" />
    </LandingCard>
  );
}

// ── Card 3: Massie — unexpected ──────────────────────────────────────────────
function Card3Massie({ onNext }) {
  return (
    <LandingCard>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.green, letterSpacing: "0.1em", marginBottom: 8 }}>AN UNEXPECTED REPUBLICAN</div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 900,
          fontSize: 26,
          color: T.text,
          lineHeight: 1.2,
          marginBottom: 16,
        }}>Some members take no PAC money</div>
      </div>

      <div style={{
        background: T.surface2,
        border: `0.5px solid ${T.green}33`,
        borderRadius: 12,
        padding: "20px",
        marginBottom: 20,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 16 }}>
          <div style={{
            width: 56, height: 56, borderRadius: "50%",
            background: T.red + "22",
            border: `2px solid ${T.red}44`,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 22, color: T.red,
          }}>M</div>
          <div>
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 18, color: T.text }}>Thomas Massie</div>
            <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 12, color: partyColor("R"), fontWeight: 700 }}>Republican · Kentucky</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
          <StatBox label="PAC Money" value="—" color={T.green} />
          <StatBox label="DAS Score" value="—" color={T.green} subtitle="Not enough data yet" />
          <StatBox label="Votes Tracked" value="—" color={T.gold} />
        </div>

        <div style={{
          fontFamily: "'Figtree', sans-serif",
          fontSize: 13,
          color: T.text2,
          lineHeight: 1.6,
          borderLeft: `2px solid ${T.green}`,
          paddingLeft: 12,
        }}>
          Not enough data yet to show this member's PAC total or how often their votes differ from party leadership.
        </div>
      </div>

      <div style={{
        background: T.surface2,
        border: `0.5px solid ${T.border}`,
        borderRadius: 8,
        padding: "12px 14px",
        fontFamily: "'Figtree', sans-serif",
        fontSize: 12,
        color: T.text2,
        marginBottom: 24,
        lineHeight: 1.5,
      }}>
        Throughline shows the good and the bad — regardless of party. If a politician is clean, we show that too.
      </div>

      <NextButton onClick={onNext} label="Next →" />
    </LandingCard>
  );
}

// ── Card 4: Pelosi — expected ────────────────────────────────────────────────
function Card4Pelosi({ onNext }) {
  return (
    <LandingCard>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.gold, letterSpacing: "0.1em", marginBottom: 8 }}>THE TRADE THAT MADE HEADLINES</div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 900,
          fontSize: 26,
          color: T.text,
          lineHeight: 1.2,
          marginBottom: 16,
        }}>A trade can be legal and still worth reading</div>
      </div>

      <div style={{
        background: T.surface2,
        border: `0.5px solid ${T.red}33`,
        borderRadius: 12,
        padding: "20px",
        marginBottom: 20,
      }}>
        {/* Timeline */}
        <div style={{ marginBottom: 16 }}>
          <TimelineEvent
            date="—"
            label="Not enough data yet"
            color={T.gold}
            isFirst
          />
          <TimelineEvent
            date="—"
            label="Not enough data yet"
            color={T.blue}
          />
          <TimelineEvent
            date="—"
            label="Not enough data yet"
            color={T.green}
            isLast
          />
        </div>

        <div style={{
          background: T.gold + "12",
          border: `0.5px solid ${T.goldBorder}`,
          borderRadius: 8,
          padding: "10px 14px",
          fontFamily: "'Figtree', sans-serif",
          fontSize: 13,
          color: T.text,
          lineHeight: 1.5,
        }}>
          "The trade is legal. The disclosure is public.{" "}
          <span style={{ color: T.gold, fontStyle: "italic" }}>You decide what it means.</span>"
        </div>
      </div>

      <div style={{
        background: T.surface2,
        border: `0.5px solid ${T.border}`,
        borderRadius: 8,
        padding: "12px 14px",
        fontFamily: "'Figtree', sans-serif",
        fontSize: 12,
        color: T.text2,
        marginBottom: 24,
        lineHeight: 1.5,
      }}>
        Throughline never says "corruption." We show you what happened and let you draw your own conclusions.
      </div>

      <NextButton onClick={onNext} label="Next →" />
    </LandingCard>
  );
}

// ── Card 5: Explainer ────────────────────────────────────────────────────────
function Card5Explainer({ onNext }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <LandingCard>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.gold, letterSpacing: "0.1em", marginBottom: 8 }}>WHAT IS THROUGHLINE?</div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 900,
          fontSize: 26,
          color: T.text,
          lineHeight: 1.2,
          marginBottom: 12,
        }}>We follow the money. You decide what it means.</div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 14, color: T.text2, lineHeight: 1.6 }}>
          Not left. Not right. Throughline maps PAC and corporate donations to the exact votes they appear to influence.
        </div>
      </div>

      {/* DAS explainer */}
      <div style={{
        background: T.surface2,
        border: `0.5px solid ${T.border}`,
        borderRadius: 12,
        padding: "18px",
        marginBottom: 16,
      }}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 15, color: T.text, marginBottom: 12 }}>
          The Donor Alignment Score (DAS)
        </div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: T.text2, lineHeight: 1.6, marginBottom: 14 }}>
          When there are enough scored votes, DAS is the share that lined up with the industries that funded the member. Below 10 scored votes, or when less than a quarter of the money can be classified, the page says not enough data.
        </div>
        {expanded && (
          <div style={{ marginTop: 14, fontFamily: "'Figtree', sans-serif", fontSize: 12, color: T.text2, lineHeight: 1.6 }}>
            This shows a match between votes and donors&apos; interests, not proof donations caused the votes. A vote counts only when the bill is already tagged with one of the 12 issues and the member&apos;s recorded position is yea or nay.
          </div>
        )}

        <button onClick={() => setExpanded(!expanded)} style={{
          background: "none", border: "none",
          fontFamily: "'Figtree', sans-serif", fontSize: 12, color: T.gold,
          cursor: "pointer", marginTop: 10, padding: 0,
        }}>
          {expanded ? "Show less ↑" : "How is this calculated? ↓"}
        </button>
      </div>

      <NextButton onClick={onNext} label="Got it →" />
    </LandingCard>
  );
}

// ── Card 6: Take the Quiz ────────────────────────────────────────────────────
function Card6Quiz({ onNext }) {
  const router = useRouter();

  return (
    <LandingCard>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.purple, letterSpacing: "0.1em", marginBottom: 8 }}>YOUR POLITICAL IDENTITY</div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 900,
          fontSize: 26,
          color: T.text,
          lineHeight: 1.2,
          marginBottom: 12,
        }}>How well does your rep represent you?</div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 14, color: T.text2, lineHeight: 1.6 }}>
          12 questions across 12 policy dimensions. Your political thumbprint compared to every member of Congress.
        </div>
      </div>

      {/* Thumbprint visual */}
      <div style={{ display: "flex", justifyContent: "center", marginBottom: 20, position: "relative" }}>
        <div style={{
          position: "absolute", inset: -20,
          background: `radial-gradient(circle, ${T.gold}10 0%, transparent 70%)`,
        }} />
        <ThumbprintLarge />
      </div>

      {/* Badges */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 24 }}>
        {["Progressive Hawk", "Classic Libertarian", "Green Democrat", "Pragmatic Centrist", "Traditional Conservative", "Progressive Communitarian"].map(b => (
          <div key={b} style={{
            background: T.surface2,
            border: `0.5px solid ${T.border}`,
            borderRadius: 20,
            padding: "4px 10px",
            fontFamily: "'Figtree', sans-serif",
            fontSize: 11,
            color: T.text2,
          }}>{b}</div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <button
          onClick={() => router.push("/quiz")}
          style={{
            flex: 2,
            background: T.gold,
            border: "none",
            borderRadius: 8,
            padding: "14px 0",
            fontFamily: "'Barlow Condensed', sans-serif",
            fontWeight: 900,
            fontSize: 15,
            color: "#0A0B0D",
            cursor: "pointer",
          }}
        >FIND YOUR SHAPE →</button>
        <button onClick={onNext} style={{
          flex: 1,
          background: "transparent",
          border: `0.5px solid ${T.border}`,
          borderRadius: 8,
          padding: "14px 0",
          fontFamily: "'Figtree', sans-serif",
          fontSize: 13,
          color: T.text2,
          cursor: "pointer",
        }}>Keep browsing</button>
      </div>
      <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.text2, textAlign: "center" }}>~4 minutes · no login required</div>
    </LandingCard>
  );
}

// ── Card 7: Your members of Congress ─────────────────────────────────────────
function Card7Local({ onNext, zip, setZip, onZipSave }) {
  const [submitted, setSubmitted] = useState(false);
  const [localZip, setLocalZip] = useState(zip);

  const handleZip = () => {
    if (localZip.length >= 5) {
      onZipSave(localZip);
      setSubmitted(true);
      setZip(localZip);
    }
  };


  return (
    <LandingCard>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.teal, letterSpacing: "0.1em", marginBottom: 8 }}>YOUR MEMBERS OF CONGRESS</div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 900,
          fontSize: 26,
          color: T.text,
          lineHeight: 1.2,
          marginBottom: 12,
        }}>Who actually represents you?</div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 14, color: T.text2, lineHeight: 1.6 }}>
          Enter your ZIP. Your senators and U.S. representative move to the front of the feed.
        </div>
      </div>

      {!submitted ? (
        <div style={{ marginBottom: 24 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
            <input
              type="text"
              inputMode="numeric"
              maxLength={5}
              placeholder="Enter zip code"
              value={localZip}
              onChange={e => setLocalZip(e.target.value.replace(/\D/g, ""))}
              onKeyDown={e => e.key === "Enter" && handleZip()}
              style={{
                flex: 1,
                background: T.surface2,
                border: `0.5px solid ${T.border}`,
                borderRadius: 8,
                padding: "14px 16px",
                fontFamily: "'Figtree', sans-serif",
                fontSize: 15,
                color: T.text,
                outline: "none",
              }}
            />
            <button onClick={handleZip} style={{
              background: T.gold,
              border: "none",
              borderRadius: 8,
              padding: "14px 20px",
              fontFamily: "'Barlow Condensed', sans-serif",
              fontWeight: 900,
              fontSize: 14,
              color: "#0A0B0D",
              cursor: "pointer",
            }}>GO</button>
          </div>
          <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.text2, textAlign: "center" }}>
            Stored locally only — we never send your zip without an account
          </div>

          <div style={{
            background: T.surface2,
            border: `0.5px solid ${T.border}`,
            borderRadius: 10,
            padding: "14px",
            marginTop: 16,
            fontFamily: "'Figtree', sans-serif",
            fontSize: 13,
            color: T.text2,
            lineHeight: 1.5,
          }}>
            Not enough data yet. Enter a ZIP to look up the representatives on file.
          </div>
        </div>
      ) : (
        <div style={{
          background: T.green + "12",
          border: `0.5px solid ${T.green}33`,
          borderRadius: 10,
          padding: "16px",
          marginBottom: 24,
          textAlign: "center",
        }}>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 18, color: T.green, marginBottom: 4 }}>✓ Zip saved</div>
          <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: T.text2 }}>Your feed will surface your reps' receipts first.</div>
        </div>
      )}

      <NextButton onClick={onNext} label={submitted ? "See my feed →" : "Skip for now →"} />
    </LandingCard>
  );
}

// ── Card 8: Follow Politicians ────────────────────────────────────────────────
function Card8Follow({ onNext, followedInSession, onFollow }) {
  const router = useRouter();
  const [suggestions, setSuggestions] = useState([
    { name: "Ted Cruz", party: "R", state: "TX", das: null, slug: "ted-cruz" },
    { name: "Thomas Massie", party: "R", state: "KY", das: null, slug: "thomas-massie" },
    { name: "Nancy Pelosi", party: "D", state: "CA", das: null, slug: "nancy-pelosi" },
  ]);
  useEffect(() => {
    let cancelled = false;
    supabase
      .from("politicians")
      .select("name, party, state, slug, donor_alignment_score, das_scored_votes")
      .in("slug", ["ted-cruz", "thomas-massie", "nancy-pelosi"])
      .then(({ data }) => {
        if (cancelled || !data?.length) return;
        const bySlug = Object.fromEntries(data.map(row => [row.slug, row]));
        setSuggestions(prev => prev.map(s => {
          const row = bySlug[s.slug];
          if (!row) return s;
          return {
            ...s,
            name: row.name || s.name,
            party: row.party || s.party,
            state: row.state || s.state,
            das: row.donor_alignment_score ?? null,
            das_scored_votes: row.das_scored_votes ?? null,
          };
        }));
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <LandingCard>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.gold, letterSpacing: "0.1em", marginBottom: 8 }}>FOLLOW POLITICIANS</div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 900,
          fontSize: 26,
          color: T.text,
          lineHeight: 1.2,
          marginBottom: 12,
        }}>Track who you care about</div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 14, color: T.text2, lineHeight: 1.5 }}>
          Follow any politician to get their receipts first in your feed.
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 24 }}>
        {suggestions.map((p) => {
          const followed = !!followedInSession[p.name];
          return (
            <div key={p.name} style={{
              background: T.surface2,
              border: `0.5px solid ${followed ? T.gold + "44" : T.border}`,
              borderRadius: 12,
              padding: "14px 16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}
                onClick={() => router.push(`/politician/${p.slug}`)}>
                <div style={{
                  width: 44, height: 44, borderRadius: "50%",
                  background: partyColor(p.party) + "22",
                  border: `1.5px solid ${partyColor(p.party)}44`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900,
                  fontSize: 16, color: partyColor(p.party),
                }}>{p.name[0]}</div>
                <div>
                  <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 14, color: T.text }}>{p.name}</div>
                  <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.text2 }}>
                    <span style={{ color: partyColor(p.party) }}>{p.party}</span> · {p.state} ·{" "}
                    <span style={{ color: T.text2 }}>{p.das_scored_votes >= 10 && p.das != null ? `Votes lined up with top donors' interests ${p.das}% of the time (${p.das_scored_votes} votes)` : "Not enough data yet"}</span>
                  </div>
                </div>
              </div>
              <button
                onClick={() => onFollow(p.name)}
                style={{
                  background: followed ? T.gold + "18" : "transparent",
                  border: `1px solid ${followed ? T.gold : T.border}`,
                  borderRadius: 20,
                  padding: "6px 16px",
                  fontFamily: "'Figtree', sans-serif",
                  fontSize: 12,
                  color: followed ? T.gold : T.text2,
                  cursor: "pointer",
                  fontWeight: followed ? 700 : 400,
                  whiteSpace: "nowrap",
                }}
              >{followed ? "✓ Following" : "+ Follow"}</button>
            </div>
          );
        })}
      </div>

      <NextButton onClick={onNext} label="Next →" />
    </LandingCard>
  );
}

// ── Card 9: Follow Issues ────────────────────────────────────────────────────
function Card9Issues({ onNext, followedTopics = [], onToggleTopic }) {
  const issues = [
    { key: "healthcare", label: "Healthcare", color: T.red },
    { key: "climate", label: "Climate", color: T.green },
    { key: "economic", label: "Economy", color: T.gold },
    { key: "guns", label: "Gun Policy", color: T.red },
    { key: "tech", label: "Tech & Privacy", color: T.blue },
    { key: "immigration", label: "Immigration", color: T.purple },
    { key: "education", label: "Education", color: "#C98E4C" },
    { key: "voting", label: "Voting Rights", color: T.purple },
    { key: "foreign", label: "Foreign Policy", color: "#7C4CC9" },
    { key: "housing", label: "Housing", color: T.green },
  ];

  const selected = followedTopics;
  const toggle = (key) => {
    const shouldFollow = !selected.includes(key);
    onToggleTopic?.(key, shouldFollow);
  };

  return (
    <LandingCard>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.gold, letterSpacing: "0.1em", marginBottom: 8 }}>FOLLOW ISSUES</div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 900,
          fontSize: 26,
          color: T.text,
          lineHeight: 1.2,
          marginBottom: 12,
        }}>What do you care about?</div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 14, color: T.text2, lineHeight: 1.5 }}>
          Sign in to save topics. They stay on your account and filter the feed.
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 24 }}>
        {issues.map(iss => {
          const active = selected.includes(iss.key);
          return (
            <button
              key={iss.key}
              onClick={() => toggle(iss.key)}
              style={{
                background: active ? iss.color + "22" : T.surface2,
                border: `1px solid ${active ? iss.color : T.border}`,
                borderRadius: 20,
                padding: "8px 14px",
                fontFamily: "'Figtree', sans-serif",
                fontSize: 13,
                color: active ? iss.color : T.text2,
                cursor: "pointer",
                fontWeight: active ? 700 : 400,
                display: "flex",
                alignItems: "center",
                gap: 6,
                transition: "all 0.2s",
              }}
            >
              {iss.label}
            </button>
          );
        })}
      </div>

      <NextButton
        onClick={onNext}
        label={selected.length > 0 ? `Apply ${selected.length} filter${selected.length > 1 ? "s" : ""} →` : "Skip →"}
      />
    </LandingCard>
  );
}

// ── Card 10: Live News + Sign In ─────────────────────────────────────────────
function Card10Signin({ onNext, onSignup }) {
  return (
    <LandingCard>
      <div style={{ marginBottom: 20 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.gold, letterSpacing: "0.1em", marginBottom: 8 }}>LIVE NOW</div>
        <div style={{
          fontFamily: "'Barlow Condensed', sans-serif",
          fontWeight: 900,
          fontSize: 26,
          color: T.text,
          lineHeight: 1.2,
          marginBottom: 12,
        }}>Not enough data yet for a live money total</div>
      </div>

      {/* Fake news card */}
      <div style={{
        background: T.surface2,
        border: `0.5px solid ${T.border}`,
        borderRadius: 12,
        overflow: "hidden",
        marginBottom: 16,
      }}>
        <div style={{
          height: 120,
          background: `linear-gradient(135deg, ${T.red}22, ${T.surface2})`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          borderBottom: `0.5px solid ${T.border}`,
        }}>
          <div style={{
            fontFamily: "'Barlow Condensed', sans-serif",
            fontWeight: 900,
            fontSize: 48,
            color: T.red,
            opacity: 0.4,
          }}>—</div>
        </div>
        <div style={{ padding: "14px" }}>
          <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 12, color: T.text2, marginBottom: 6 }}>No live item loaded</div>
          <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 15, color: T.text, lineHeight: 1.3 }}>
            Not enough data yet. Sign in to compare your quiz with the representatives on file.
          </div>
        </div>
      </div>

      {/* Context block */}
      <div style={{
        background: T.gold + "10",
        border: `0.5px solid ${T.goldBorder}`,
        borderRadius: 10,
        padding: "14px",
        marginBottom: 24,
      }}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 14, color: T.gold, marginBottom: 6 }}>
          Sign in to see your alignment
        </div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: T.text2, lineHeight: 1.5 }}>
          Based on your quiz results, see exactly how your senators' pharma votes compare to what you believe — before they vote this week.
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <button
          onClick={() => onSignup && onSignup({ trigger: "generic", message: "" })}
          style={{
            flex: 2,
            background: T.gold,
            border: "none",
            borderRadius: 8,
            padding: "14px 0",
            fontFamily: "'Barlow Condensed', sans-serif",
            fontWeight: 900,
            fontSize: 15,
            color: "#0A0B0D",
            cursor: "pointer",
          }}
        >CREATE ACCOUNT →</button>
        <button onClick={onNext} style={{
          flex: 1,
          background: "transparent",
          border: `0.5px solid ${T.border}`,
          borderRadius: 8,
          padding: "14px 0",
          fontFamily: "'Figtree', sans-serif",
          fontSize: 13,
          color: T.text2,
          cursor: "pointer",
        }}>Browse first</button>
      </div>
    </LandingCard>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SHARED SUBCOMPONENTS
// ═══════════════════════════════════════════════════════════════════════════════

function LandingCard({ children }) {
  return (
    <div style={{
      background: T.surface,
      border: `0.5px solid ${T.border}`,
      borderRadius: 16,
      padding: "24px",
      marginBottom: 16,
    }}>
      {children}
    </div>
  );
}

function NextButton({ onClick, label = "Next →" }) {
  return (
    <button
      onClick={onClick}
      style={{
        width: "100%",
        background: T.gold,
        border: "none",
        borderRadius: 8,
        padding: "14px 0",
        fontFamily: "'Barlow Condensed', sans-serif",
        fontWeight: 900,
        fontSize: 15,
        color: "#0A0B0D",
        cursor: "pointer",
        letterSpacing: "0.02em",
      }}
    >{label}</button>
  );
}

function StatBox({ label, value, color, subtitle }) {
  return (
    <div style={{
      flex: 1,
      background: T.surface,
      border: `0.5px solid ${T.border}`,
      borderRadius: 8,
      padding: "10px 12px",
      textAlign: "center",
    }}>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 20, color, lineHeight: 1 }}>{value}</div>
      {subtitle && <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 10, color, opacity: 0.7, marginTop: 1 }}>{subtitle}</div>}
      <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 10, color: T.text2, marginTop: 4 }}>{label}</div>
    </div>
  );
}

function ScoreBadge({ score, label, color }) {
  return (
    <div style={{
      flex: 1,
      background: color + "12",
      border: `0.5px solid ${color}44`,
      borderRadius: 8,
      padding: "8px",
      textAlign: "center",
    }}>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 13, color, lineHeight: 1 }}>{score}</div>
      <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 10, color: T.text2, marginTop: 3 }}>{label}</div>
    </div>
  );
}

function TimelineEvent({ date, label, color, isFirst, isLast }) {
  return (
    <div style={{ display: "flex", gap: 12, paddingBottom: isLast ? 0 : 12 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ width: 10, height: 10, borderRadius: "50%", background: color, flexShrink: 0, boxShadow: `0 0 6px ${color}` }} />
        {!isLast && <div style={{ width: 1, flex: 1, background: T.border, marginTop: 4 }} />}
      </div>
      <div style={{ paddingBottom: isLast ? 0 : 4 }}>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: color, marginBottom: 2 }}>{date}</div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: T.text, lineHeight: 1.4 }}>{label}</div>
      </div>
    </div>
  );
}

function ThumbprintLarge() {
  const size = 140;
  const cx = size / 2, cy = size / 2;
  const maxR = size / 2 - 10;
  const n = 12;
  const vals = [0.85, 0.4, 0.9, 0.6, 0.55, 0.3, 0.75, 0.95, 0.45, 0.65, 0.8, 0.35];
  const colors = Object.values(DIMENSION_COLORS);

  const getPoint = (i, r) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  const rings = [0.33, 0.66, 1.0].map(f =>
    Array.from({ length: n }, (_, i) => getPoint(i, maxR * f))
      .map((p, j) => (j === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`))
      .join(" ") + "Z"
  );

  const userPoints = vals.map((v, i) => getPoint(i, maxR * Math.max(0.1, v)));
  const userPath = userPoints.map((p, i) => (i === 0 ? `M${p[0]},${p[1]}` : `L${p[0]},${p[1]}`)).join(" ") + "Z";

  return (
    <svg width={size} height={size} style={{ filter: `drop-shadow(0 0 12px ${T.gold}44)` }}>
      {rings.map((d, i) => <path key={i} d={d} fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth={0.5} />)}
      {colors.map((c, i) => {
        const [x, y] = getPoint(i, maxR + 6);
        return <circle key={i} cx={x} cy={y} r={2.5} fill={c} opacity={0.8} />;
      })}
      <path d={userPath} fill={T.gold + "18"} stroke={T.gold} strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={cx} cy={cy} r={3} fill={T.gold} />
    </svg>
  );
}

// ── Rep Strip (State 2) ───────────────────────────────────────────────────────
function RepStrip({ zip }) {
  const state = zipToState(zip);
  if (!state) return null;
  return (
    <div style={{
      background: T.surface2,
      border: `0.5px solid ${T.border}`,
      borderRadius: 10,
      padding: "12px 16px",
      marginBottom: 16,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
    }}>
      <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 12, color: T.text2 }}>
        Your reps ({state}) appear first in your feed
      </div>
      <div style={{
        fontFamily: "'Figtree', sans-serif",
        fontSize: 11,
        color: T.gold,
        background: T.gold + "14",
        border: `0.5px solid ${T.gold}33`,
        borderRadius: 20,
        padding: "3px 10px",
      }}>Zip {zip}</div>
    </div>
  );
}

// ── Sign-up bottom sheet ──────────────────────────────────────────────────────
function SignupSheet({ trigger, message, onClose, onSignIn, onSignUp }) {
  return (
    <div style={{
      position: "fixed", inset: 0, zIndex: 200,
      background: "rgba(0,0,0,0.7)",
      backdropFilter: "blur(4px)",
      display: "flex",
      alignItems: "flex-end",
      justifyContent: "center",
    }} onClick={onClose}>
      <div
        style={{
          width: "100%",
          maxWidth: 600,
          background: T.surface,
          border: `0.5px solid ${T.border}`,
          borderTopLeftRadius: 20,
          borderTopRightRadius: 20,
          padding: "32px 24px 48px",
        }}
        onClick={e => e.stopPropagation()}
      >
        <div style={{ width: 40, height: 4, background: T.border, borderRadius: 2, margin: "0 auto 24px" }} />

        {message && (
          <div style={{
            background: T.gold + "12",
            border: `0.5px solid ${T.goldBorder}`,
            borderRadius: 8,
            padding: "12px 14px",
            fontFamily: "'Figtree', sans-serif",
            fontSize: 13,
            color: T.text2,
            marginBottom: 20,
            lineHeight: 1.5,
          }}>{message}</div>
        )}

        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 900, fontSize: 22, color: T.text, marginBottom: 8, lineHeight: 1.2 }}>
          {trigger === "save" ? "Save receipts to your account" :
           trigger === "follow" ? "Follow politicians" :
           trigger === "call" ? "Get your call script" :
           "Join Throughline"}
        </div>
        <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: T.text2, marginBottom: 24, lineHeight: 1.5 }}>
          Free forever. No ads. We never sell your data.
        </div>

        <button
          onClick={onSignUp || onSignIn}
          style={{
            width: "100%",
            background: T.gold,
            border: "none",
            borderRadius: 10,
            padding: "16px 0",
            fontFamily: "'Barlow Condensed', sans-serif",
            fontWeight: 900,
            fontSize: 16,
            color: "#0A0B0D",
            cursor: "pointer",
            marginBottom: 10,
          }}
        >CREATE ACCOUNT →</button>

        <button onClick={onSignIn} style={{
          width: "100%",
          background: "transparent",
          border: `0.5px solid ${T.border}`,
          borderRadius: 10,
          padding: "14px 0",
          fontFamily: "'Figtree', sans-serif",
          fontSize: 14,
          color: T.text2,
          cursor: "pointer",
          marginBottom: 10,
        }}>Sign in to existing account</button>

        <button onClick={onClose} style={{
          width: "100%",
          background: "transparent",
          border: "none",
          fontFamily: "'Figtree', sans-serif",
          fontSize: 13,
          color: T.text2,
          cursor: "pointer",
          padding: "8px 0",
        }}>Keep browsing without an account</button>
      </div>
    </div>
  );
}

// ── Upcoming Events Strip ─────────────────────────────────────────────────────
function UpcomingEventsStrip({ events }) {
  const router = useRouter();

  const COLORS = {
    rally: "#c9a84c", town_hall: "#5b9cf6", voter_reg: "#4caf7d",
    phone_bank: "#9b8ff5", canvass: "#4cc9c9", speaker: "#c98e4c",
  };
  const LABELS = {
    rally: "Rally", town_hall: "Town Hall", voter_reg: "Voter Reg",
    phone_bank: "Phone Bank", canvass: "Canvassing", speaker: "Speaker",
  };

  function daysAway(dateStr) {
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const target = new Date(dateStr); target.setHours(0, 0, 0, 0);
    return Math.round((target - today) / (1000 * 60 * 60 * 24));
  }

  return (
    <div style={{ marginBottom: 20 }}>
      <style>{`.upcoming-strip::-webkit-scrollbar { display: none; }`}</style>
      <div style={{
        display: "flex", alignItems: "center",
        justifyContent: "space-between", marginBottom: 10,
      }}>
        <div style={{
          fontFamily: "Arial Black", fontSize: 11,
          letterSpacing: "0.12em", color: T.text2, textTransform: "uppercase",
        }}>
          📅 Upcoming Near You
        </div>
        <button
          onClick={() => router.push("/events")}
          style={{
            background: "none", border: "none",
            fontFamily: "'Figtree', sans-serif", fontSize: 12,
            color: T.gold, cursor: "pointer",
          }}
        >
          See all →
        </button>
      </div>
      <div
        className="upcoming-strip"
        style={{
          display: "flex", gap: 10, overflowX: "auto",
          scrollbarWidth: "none", msOverflowStyle: "none", paddingBottom: 2,
        }}
      >
        {events.map(ev => {
          const color = COLORS[ev.event_type] || T.text2;
          const label = LABELS[ev.event_type] || ev.event_type;
          const days  = daysAway(ev.event_date);
          return (
            <div
              key={ev.id}
              onClick={() => router.push("/events")}
              style={{
                flexShrink: 0, background: T.surface,
                border: `0.5px solid ${T.border}`,
                borderRadius: 10, padding: "12px 14px",
                minWidth: 160, maxWidth: 200, cursor: "pointer",
              }}
            >
              <div style={{ marginBottom: 6 }}>
                <span style={{
                  fontFamily: "Arial Black", fontSize: 9,
                  letterSpacing: "0.1em", padding: "2px 8px",
                  borderRadius: 20, background: color + "22",
                  color, border: `1px solid ${color}44`,
                }}>
                  {label.toUpperCase()}
                </span>
              </div>
              <div style={{
                fontFamily: "Arial Black", fontSize: 12,
                color: T.text, lineHeight: 1.3, marginBottom: 6,
                display: "-webkit-box", WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical", overflow: "hidden",
              }}>
                {ev.title}
              </div>
              <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: T.gold }}>
                {days === 0 ? "Today" : days === 1 ? "Tomorrow" : `${days} days away`}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

