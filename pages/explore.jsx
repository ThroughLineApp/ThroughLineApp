import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/router";
import supabase from "../lib/supabase";
import SeoHead from "../components/SeoHead";
import { useAuth } from "../lib/auth";
import { chamberLabel } from "../lib/chamber";
import { exploreSearchFromQuery } from "../lib/heroSearch";
import beliefScoring from "../lib/beliefScoring";
import dasLib from "../lib/das";
import { officialParty } from "../lib/officialParty";
import politicianMatch from "../lib/politicianMatch";
import pillarScores from "../lib/pillarScores";

const { userDimensionScores } = beliefScoring;
const { dasDisplay } = dasLib;
const { politicianMatchPercent } = politicianMatch;
const { matchingVoteScores } = pillarScores;
import Nav from "../components/Nav";
import AlignmentScores from "../components/AlignmentScores";
import MediaExplore from "../components/media/MediaExplore";
import { bioguidePhotoUrl } from "../lib/politicianPhoto";

// ── Global styles ─────────────────────────────────────────────────────────────
const GLOBAL_STYLES = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0a0b0d; font-family: var(--tl-sans); }
  @keyframes pulse { 0%, 100% { opacity: 0.4; } 50% { opacity: 0.8; } }
  @keyframes fadeIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
  @keyframes shimmer { 0% { background-position: -400px 0; } 100% { background-position: 400px 0; } }
  .pol-card { transition: border-color 0.2s; }
  .pol-card:hover { border-color: rgba(201,168,76,0.4) !important; }
  .pol-card-scores-phone { display: none; }
  @media (max-width: 640px) {
    .pol-card-stats { flex-wrap: wrap; }
    .pol-card-scores-phone { display: block; width: 100%; margin-top: 14px; }
    .pol-card-scores-desktop { display: none; }
  }
`;

// ── Constants ─────────────────────────────────────────────────────────────────
const C = {
  bg: "#0a0b0d", card: "#11131a", gold: "#c9a84c",
  parchment: "#e8dfc8", parchmentDim: "#a89d88",
  red: "#c94c4c", green: "#4ca87c", blue: "#4c78c9", purple: "#8e4cc9",
  border: "rgba(201,168,76,0.15)", borderHover: "rgba(201,168,76,0.4)",
};

const DIMS = [
  "economic","healthcare","climate","criminal","immigration",
  "foreign","education","freedom","guns","housing","tech","voting",
];

const DIMENSION_LABELS = {
  economic:"Economic Policy", healthcare:"Healthcare", climate:"Climate & Energy",
  criminal:"Criminal Justice", immigration:"Immigration", foreign:"Foreign Policy",
  education:"Education", freedom:"Personal Freedom", guns:"Gun Policy",
  housing:"Housing & Urban", tech:"Tech & Privacy", voting:"Electoral Rights",
};

const DIMENSION_SCORE_COLS = {
  economic:"score_economic", healthcare:"score_healthcare", climate:"score_climate",
  criminal:"score_criminal", immigration:"score_immigration", foreign:"score_foreign",
  education:"score_education", freedom:"score_freedom", guns:"score_guns",
  housing:"score_housing", tech:"score_tech", voting:"score_voting",
};

const US_STATES = [
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA",
  "KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ",
  "NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT",
  "VA","WA","WV","WI","WY",
];

// ── Helpers ───────────────────────────────────────────────────────────────────
function partyColor(party) {
  if (!party) return C.gold;
  const p = party.toUpperCase();
  if (p === "D" || p.startsWith("DEM")) return C.blue;
  if (p === "R" || p.startsWith("REP")) return C.red;
  return C.purple;
}

function partyLabel(party) {
  if (!party) return "—";
  const p = party.toUpperCase();
  if (p === "D" || p.startsWith("DEM")) return "DEM";
  if (p === "R" || p.startsWith("REP")) return "REP";
  if (p === "I" || p === "IND" || p === "INDEPENDENT") return "IND";
  return party;
}

function partyBg(party) {
  if (!party) return "rgba(201,168,76,0.2)";
  const p = party.toUpperCase();
  if (p === "D" || p.startsWith("DEM")) return "rgba(76,120,201,0.2)";
  if (p === "R" || p.startsWith("REP")) return "rgba(201,76,76,0.2)";
  return "rgba(142,76,201,0.2)";
}

function dasColor(score) {
  if (score == null) return C.parchmentDim;
  return C.gold;
}

function matchColor(pct) {
  if (pct > 65) return C.green;
  if (pct >= 40) return C.gold;
  return C.red;
}

function calcMatch(quizScores, politician) {
  if (!quizScores) return null;
  return politicianMatchPercent(quizScores, matchingVoteScores(politician, politician._pillarRows || []));
}

function getTopDims(quizScores, n = 3) {
  return DIMS
    .filter(d => quizScores?.[d] != null)
    .sort((a, b) => Math.abs(quizScores[b] ?? 0) - Math.abs(quizScores[a] ?? 0))
    .slice(0, n);
}

function getAlignment(userScore, polScore) {
  const sameDir = (userScore > 0 && polScore > 0) || (userScore < 0 && polScore < 0) || (userScore === 0 && polScore === 0);
  const diff = Math.abs(userScore - polScore);
  if (sameDir && diff <= 8)   return { label: "Aligned",  color: C.green, barW: "100%" };
  if (!sameDir || diff > 12)  return { label: "Mismatch", color: C.red,   barW: "20%"  };
  return                             { label: "Mixed",    color: C.gold,  barW: "50%"  };
}

// ── SkeletonCard ──────────────────────────────────────────────────────────────
function SkeletonCard() {
  const shimmerStyle = {
    background: "linear-gradient(90deg, #11131a 25%, #1a1d26 50%, #11131a 75%)",
    backgroundSize: "800px 100%",
    animation: "shimmer 1.5s infinite",
    borderRadius: 4,
  };
  const bar = (w, h) => (
    <div style={{ height: h, width: w, ...shimmerStyle, marginBottom: 6 }} />
  );
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20 }}>
      <div style={{ display:"flex", alignItems:"center", gap:14, marginBottom:16 }}>
        <div style={{ width:56, height:56, borderRadius:"50%", flexShrink:0, ...shimmerStyle }} />
        <div style={{ flex:1 }}>
          {bar("55%", 18)}
          {bar("35%", 11)}
          {bar("45%", 11)}
        </div>
        <div style={{ width:80, height:32, ...shimmerStyle, borderRadius:6 }} />
      </div>
      <div style={{ display:"flex", gap:10, marginBottom:14 }}>
        {[0,1,2].map(i => <div key={i} style={{ flex:1, height:60, ...shimmerStyle, borderRadius:8 }} />)}
      </div>
      {bar("100%", 12)}
      {bar("80%", 10)}
    </div>
  );
}

// ── PoliticianCard ────────────────────────────────────────────────────────────
function PoliticianCard({ politician, quizScores, donationData, isMyRep, isFollowing, onFollowToggle, router, authLoading }) {
  const [imgError, setImgError] = useState(false);
  const photoUrl = bioguidePhotoUrl(politician.bioguide_id);
  const displayParty = officialParty(politician.bioguide_id, politician.party);
  const pColor   = partyColor(displayParty);
  const dasView  = dasDisplay(politician);
  const das      = dasView.ready ? dasView.score : null;

  // Match %
  const matchPct = calcMatch(quizScores, politician);

  // Donation bar
  const smallTotal = Number(donationData?.small_dollar_total) || 0;
  const pacTotal   = Number(donationData?.pac_total) || 0;
  const donTotal   = smallTotal + pacTotal;
  const smallPct   = donTotal > 0 ? Math.round((smallTotal / donTotal) * 100) : 0;
  const pacPct     = donTotal > 0 ? Math.round((pacTotal   / donTotal) * 100) : 0;
  const donLoading = donationData == null;
  const hasDonationTotals = donTotal > 0;

  // Top 3 issue alignment
  const topDims = quizScores ? getTopDims(quizScores) : [];

  // Initials fallback
  const initials = (() => {
    const parts = (politician.name || "").split(" ").filter(Boolean);
    if (parts.length >= 2) return parts[0][0] + parts[parts.length - 1][0];
    if (parts.length === 1) return parts[0][0];
    return "?";
  })();

  return (
    <div className="pol-card" style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: 20, position:"relative", animation:"fadeIn 0.3s ease forwards" }}>

      {/* ── ROW 1: IDENTITY ── */}
      <div style={{ display:"flex", alignItems:"flex-start", gap:14 }}>
        {/* Photo */}
        <div style={{ flexShrink:0 }}>
          {photoUrl && !imgError ? (
            <img src={photoUrl} alt={politician.name} onError={() => setImgError(true)}
              style={{ width:56, height:56, borderRadius:"50%", objectFit:"cover", border:`2px solid ${pColor}` }} />
          ) : (
            <div style={{ width:56, height:56, borderRadius:"50%", background:pColor, display:"flex", alignItems:"center", justifyContent:"center", fontFamily:"var(--tl-sans)", fontSize:20, fontWeight:700, color:"#e8dfc8" }}>
              {initials}
            </div>
          )}
        </div>

        {/* Name + meta */}
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontFamily:"var(--tl-sans)", fontSize:22, fontWeight:700, color:C.parchment, lineHeight:1.15, marginBottom:2, display:"-webkit-box", WebkitLineClamp:2, WebkitBoxOrient:"vertical", overflow:"hidden" }}>
            {politician.name}
          </div>
          <div style={{ fontSize:12, color:C.parchmentDim, marginBottom:6 }}>
            {politician.state}{politician.state && politician.chamber ? " · " : ""}{chamberLabel(politician.chamber)}
          </div>
          {/* Badges */}
          <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
            <span style={{ fontFamily:"var(--tl-sans)", fontSize:10, letterSpacing:"0.1em", padding:"2px 8px", borderRadius:10, background:partyBg(politician.party), color:pColor }}>
              {partyLabel(displayParty)}
            </span>
            {isMyRep && (
              <span style={{ fontFamily:"var(--tl-sans)", fontSize:10, letterSpacing:"0.1em", padding:"2px 8px", borderRadius:10, background:"rgba(201,168,76,0.2)", color:C.gold }}>
                YOUR REP
              </span>
            )}
            {isFollowing && (
              <span style={{ fontFamily:"var(--tl-sans)", fontSize:10, letterSpacing:"0.1em", padding:"2px 8px", borderRadius:10, background:"rgba(76,168,124,0.2)", color:C.green }}>
                FOLLOWING
              </span>
            )}
          </div>
        </div>

        {/* Follow button */}
        <button type="button" onClick={() => onFollowToggle(politician)}
          style={{ flexShrink:0, fontFamily:"var(--tl-sans)", fontSize:12, letterSpacing:"0.08em", padding:"6px 14px", borderRadius:6, cursor:"pointer", transition:"all 0.15s",
            background: isFollowing ? "rgba(76,168,124,0.1)" : "transparent",
            border: isFollowing ? `1px solid ${C.green}` : `1px solid ${C.gold}`,
            color: isFollowing ? C.green : C.gold,
          }}>
          {isFollowing ? "✓ Following" : "+ Follow"}
        </button>
      </div>

      <div className="pol-card-scores-phone" style={{ background:C.bg, borderRadius:8, padding:"10px 14px" }}>
        <AlignmentScores politician={politician} compact />
      </div>

      {/* ── ROW 2: STAT CHIPS ── */}
      <div className="pol-card-stats" style={{ display:"flex", gap:10, marginTop:14 }}>
        {/* Match % */}
        <div style={{ flex:1, background:C.bg, borderRadius:8, padding:"10px 14px", textAlign:"center" }}>
          {authLoading ? (
            <div style={{ height:34 }} />
          ) : quizScores && matchPct != null ? (
            <>
              <div style={{ fontFamily:"var(--tl-sans)", fontSize:24, fontWeight:700, color:matchColor(matchPct), lineHeight:1 }}>
                {matchPct}<span style={{ fontSize:14 }}>%</span>
              </div>
              <div style={{ fontSize:10, color:C.parchmentDim, marginTop:3, fontFamily:"var(--tl-sans)" }}>match</div>
            </>
          ) : (
            <>
              <div style={{ fontSize:18, lineHeight:1 }}>🔒</div>
              <div style={{ fontSize:11, color:C.parchmentDim, marginTop:3, fontFamily:"var(--tl-sans)" }}>Take quiz</div>
            </>
          )}
        </div>

        {/* Alignment */}
        <div className="pol-card-scores-desktop" style={{ flex:2, background:C.bg, borderRadius:8, padding:"10px 14px" }}>
          <AlignmentScores politician={politician} compact />
        </div>

        {/* Donation source */}
        <div style={{ flex:1, background:C.bg, borderRadius:8, padding:"10px 14px", textAlign:"center" }}>
          {donLoading ? (
            <div style={{ fontSize:11, color:C.parchmentDim, fontFamily:"var(--tl-sans)", paddingTop:6 }}>Loading...</div>
          ) : hasDonationTotals ? (
            <>
              <div style={{ fontFamily:"var(--tl-sans)", fontSize:11, fontWeight:700, lineHeight:1.3, color: smallTotal > pacTotal ? C.green : C.red }}>
                {smallTotal > pacTotal ? "Mostly small $" : "Mostly PAC $"}
              </div>
              <div style={{ fontSize:10, color:C.parchmentDim, marginTop:3, fontFamily:"var(--tl-sans)" }}>funding source</div>
            </>
          ) : (
            <>
              <div style={{ fontFamily:"var(--tl-sans)", fontSize:11, fontWeight:700, lineHeight:1.3, color:C.parchmentDim }}>
                No donation data
              </div>
              <div style={{ fontSize:10, color:C.parchmentDim, marginTop:3, fontFamily:"var(--tl-sans)" }}>funding source</div>
            </>
          )}
        </div>
      </div>

      {/* ── ROW 3: DONATION BAR ── */}
      <div style={{ marginTop:14 }}>
        <div style={{ fontFamily:"var(--tl-mono)", fontSize:10, color:C.parchmentDim, letterSpacing:"0.15em", marginBottom:6, textTransform:"uppercase" }}>
          Donation Sources
        </div>
        <div style={{ width:"100%", height:12, borderRadius:6, overflow:"hidden", background:C.bg, display:"flex", position:"relative", alignItems:"center", justifyContent:"center" }}>
          {donLoading ? (
            <div style={{ flex:1, background:"#1a1d26", animation:"shimmer 1.5s infinite", backgroundSize:"800px 100%", height:"100%" }} />
          ) : !hasDonationTotals ? (
            <>
              <div style={{ position:"absolute", inset:0, background:"#1a1d26" }} />
              <span style={{ position:"relative", zIndex:1, fontSize:10, color:C.parchmentDim, fontFamily:"var(--tl-sans)" }}>No donation data</span>
            </>
          ) : (
            <>
              <div style={{ width:`${smallPct}%`, background:C.green, height:"100%", transition:"width 0.5s ease" }} />
              <div style={{ width:`${pacPct}%`,   background:C.gold,  height:"100%", transition:"width 0.5s ease" }} />
            </>
          )}
        </div>
        <div style={{ display:"flex", justifyContent:"space-between", marginTop:4, gap:4 }}>
          <span style={{ fontSize:10, color:C.green, fontFamily:"var(--tl-sans)" }}>Small dollar {smallPct}%</span>
          <span style={{ fontSize:10, color:C.gold,  fontFamily:"var(--tl-sans)" }}>PAC money {pacPct}%</span>
          <span style={{ fontSize:10, color:C.parchmentDim, opacity:0.5, fontFamily:"var(--tl-sans)" }}>Dark money — data pending</span>
        </div>
      </div>

      {/* ── ROW 4: ISSUE ALIGNMENT ── */}
      {quizScores && topDims.length > 0 ? (
        <div style={{ marginTop:14 }}>
          <div style={{ fontFamily:"var(--tl-mono)", fontSize:10, color:C.parchmentDim, letterSpacing:"0.15em", marginBottom:8, textTransform:"uppercase" }}>
            Your Top Issues
          </div>
          {topDims.map(dim => {
            const userScore = quizScores[dim] ?? 50;
            const polScore  = politician[DIMENSION_SCORE_COLS[dim]] ?? 50;
            const { label, color, barW } = getAlignment(userScore, polScore);
            return (
              <div key={dim} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
                <span style={{ fontFamily:"var(--tl-sans)", fontSize:11, color:C.parchmentDim, width:120, flexShrink:0 }}>
                  {DIMENSION_LABELS[dim]}
                </span>
                <div style={{ flex:1, height:4, borderRadius:2, background:C.bg, overflow:"hidden" }}>
                  <div style={{ width:barW, height:"100%", background:color, transition:"width 0.4s ease" }} />
                </div>
                <span style={{ fontFamily:"var(--tl-sans)", fontSize:10, letterSpacing:"0.1em", color, width:52, textAlign:"right" }}>
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      ) : (politician.top_donor_industry && politician.top_donor_industry.toLowerCase() !== "unknown") ? (
        <div style={{ marginTop:14 }}>
          <span style={{ fontSize:11, color:C.parchmentDim, fontFamily:"var(--tl-sans)" }}>
            Top donor: {politician.top_donor_industry}
          </span>
        </div>
      ) : null}

      {/* ── ROW 5: ACTION BUTTONS ── */}
      <div style={{ marginTop:16, display:"flex", flexWrap:"wrap", gap:8 }}>
        <button type="button"
          onClick={() => router.push(`/politician/${politician.slug}?tab=receipt`)}
          style={{ fontFamily:"var(--tl-sans)", fontSize:13, letterSpacing:"0.1em", padding:"8px 16px", borderRadius:6, cursor:"pointer", background:C.gold, color:"#0a0b0d", border:"none", whiteSpace:"nowrap" }}>
          SEE THE RECEIPTS →
        </button>
        <button type="button"
          onClick={() => router.push(`/politician/${politician.slug}?tab=voting`)}
          style={{ fontFamily:"var(--tl-sans)", fontSize:13, letterSpacing:"0.1em", padding:"8px 16px", borderRadius:6, cursor:"pointer", background:"transparent", border:`1px solid ${C.gold}`, color:C.gold, whiteSpace:"nowrap" }}>
          VOTING HISTORY
        </button>
        <button type="button"
          onClick={() => router.push(`/politician/${politician.slug}?tab=biography`)}
          style={{ fontFamily:"var(--tl-sans)", fontSize:13, letterSpacing:"0.1em", padding:"8px 16px", borderRadius:6, cursor:"pointer", background:"transparent", border:`1px solid ${C.gold}`, color:C.gold, whiteSpace:"nowrap" }}>
          BIOGRAPHY
        </button>
        <button type="button"
          onClick={() => router.push("/call")}
          style={{ fontFamily:"var(--tl-sans)", fontSize:13, letterSpacing:"0.1em", padding:"8px 16px", borderRadius:6, cursor:"pointer", background:"transparent", border:`1px solid ${C.parchmentDim}`, color:C.parchmentDim, whiteSpace:"nowrap" }}>
          CALL THIS REP
        </button>
      </div>
    </div>
  );
}

// ── Pill button helper ────────────────────────────────────────────────────────
function Pill({ label, active, onClick, disabled }) {
  return (
    <button type="button" className="tl-filter-chip" onClick={onClick} disabled={disabled}
      style={{ fontFamily:"var(--tl-sans)", fontSize:12, letterSpacing:"0.08em", padding:"5px 14px", borderRadius:20, cursor:disabled?"default":"pointer", whiteSpace:"nowrap", flexShrink:0, transition:"all 0.15s",
        background: active ? C.gold : "transparent",
        border: `1px solid ${active ? C.gold : (disabled ? C.parchmentDim : C.gold)}`,
        color: active ? "#0a0b0d" : (disabled ? C.parchmentDim : C.gold),
        opacity: disabled ? 0.5 : 1,
      }}>
      {label}
    </button>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function ExplorePage() {
  const router = useRouter();
  const { user, profile, loading: authLoading, requireAuth } = useAuth();

  const [politicians,  setPoliticians]  = useState([]);
  const [donationMap,  setDonationMap]  = useState({});
  const [loading,      setLoading]      = useState(true);
  const [error,        setError]        = useState(null);
  const [followingMap, setFollowingMap] = useState({});
  const [isMobile,     setIsMobile]     = useState(false);

  // Filter + sort state
  const [searchTerm,    setSearchTerm]    = useState("");
  const [partyFilter,   setPartyFilter]   = useState("All");
  const [chamberFilter, setChamberFilter] = useState("All");
  const [stateFilter,   setStateFilter]   = useState("All States");
  const [sortBy,        setSortBy]        = useState("prominence");
  const [queryReady,    setQueryReady]    = useState(false);
  const [section,       setSection]       = useState("politicians");

  const quizScores = userDimensionScores(profile);
  const hasQuiz = quizScores != null;

  // Prefill search from /explore?q= on first load and when the query changes.
  useEffect(() => {
    if (!router.isReady) return;
    setSearchTerm(exploreSearchFromQuery(router.query));
    setSection(router.query.section === "media" ? "media" : "politicians");
    setQueryReady(true);
  }, [router.isReady, router.query.q, router.query.section]);

  // Mobile detection
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Sync followingMap from profile
  useEffect(() => {
    if (!profile?.followed_politicians) return;
    const map = {};
    profile.followed_politicians.forEach(id => { map[id] = true; });
    setFollowingMap(map);
  }, [profile?.followed_politicians]);

  // Load politicians + donations
  const loadData = useCallback(async (nameSearch = "") => {
    setLoading(true);
    setError(null);
    try {
      let query = supabase
        .from("politicians")
        .select("id, name, party, state, chamber, slug, bioguide_id, donor_alignment_score, das_scored_votes, big_money_alignment, big_money_share, big_money_amount, recorded_money_total, big_money_scored_votes, big_money_basis, small_donor_alignment, small_donor_basis, small_dollar_share, small_donor_percentile, score_economic, score_healthcare, score_climate, score_criminal, score_immigration, score_foreign, score_education, score_freedom, score_guns, score_housing, score_tech, score_voting, prominence_score, top_donor_industry")
        .order("prominence_score", { ascending: false })
        .limit(100);

      if (nameSearch.length >= 2) {
        query = query.ilike("name", `%${nameSearch}%`);
      }

      const { data: pols, error: polsError } = await query;

      if (polsError) throw polsError;
      const loaded = pols || [];
      if (loaded.length) {
        const ids = loaded.map((p) => p.id).filter(Boolean);
        const { data: pillarRows, error: pillarError } = await supabase
          .from("politician_pillar_scores")
          .select("politician_id, pillar, vote_score, vote_count, rhetoric_score, rhetoric_count, gap_score")
          .in("politician_id", ids);
        if (!pillarError && pillarRows) {
          const byId = {};
          for (const row of pillarRows) {
            if (!byId[row.politician_id]) byId[row.politician_id] = [];
            byId[row.politician_id].push(row);
          }
          loaded.forEach((p) => { p._pillarRows = byId[p.id] || []; });
        }
      }
      setPoliticians(loaded);

      // Batch-fetch donation breakdowns in parallel
      if (loaded && loaded.length > 0) {
        const results = await Promise.all(
          loaded.map(p =>
            supabase.rpc("get_donation_breakdown", { pol_id: p.id })
              .then(({ data }) => ({ id: p.id, data: data?.[0] ?? null }))
              .catch(() => ({ id: p.id, data: null }))
          )
        );
        const map = {};
        results.forEach(r => {
          map[r.id] = r.data || { small_dollar_total: 0, pac_total: 0 };
        });
        setDonationMap(map);
      }
    } catch (e) {
      console.error("Explore load error:", e.message);
      setError("Could not load politicians.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!queryReady || section !== "politicians") return;
    const delay = searchTerm.length > 0 ? 300 : 0;
    const timer = setTimeout(() => loadData(searchTerm), delay);
    return () => clearTimeout(timer);
  }, [searchTerm, loadData, queryReady, section]);

  // Follow toggle
  const handleFollowToggle = async (politician) => {
    if (!user) { requireAuth("Sign in to follow politicians and get alerts."); return; }

    const currentFollowed = profile?.followed_politicians || [];
    const isNowFollowing = followingMap[politician.id];
    const newFollowed = isNowFollowing
      ? currentFollowed.filter(s => s !== politician.id)
      : [...currentFollowed, politician.id];

    // Optimistic update
    setFollowingMap(prev => ({ ...prev, [politician.id]: !isNowFollowing }));

    try {
      await supabase
        .from("profiles")
        .update({ followed_politicians: newFollowed })
        .eq("id", user.id);
    } catch (e) {
      // Revert on failure
      setFollowingMap(prev => ({ ...prev, [politician.id]: isNowFollowing }));
      console.error("Follow toggle failed:", e.message);
    }
  };

  // Clear all filters
  const clearFilters = () => {
    setSearchTerm(""); setPartyFilter("All");
    setChamberFilter("All"); setStateFilter("All States");
  };

  // Filtered + sorted list
  const myReps = profile?.my_reps || [];
  const processed = politicians
    .filter(p => {
      if (partyFilter !== "All") {
        const pl = partyLabel(p.party);
        if (partyFilter === "D" && pl !== "DEM") return false;
        if (partyFilter === "R" && pl !== "REP") return false;
        if (partyFilter === "I" && pl !== "IND") return false;
      }
      if (chamberFilter !== "All" && p.chamber !== chamberFilter) return false;
      if (stateFilter !== "All States" && p.state !== stateFilter) return false;
      return true;
    })
    .map(p => ({
      ...p,
      _isMyRep:  myReps.includes(p.bioguide_id),
      _matchPct: calcMatch(quizScores, p),
    }))
    .sort((a, b) => {
      // Always pin YOUR REP first
      if (a._isMyRep && !b._isMyRep) return -1;
      if (!a._isMyRep && b._isMyRep) return 1;
      if (sortBy === "match" && hasQuiz) {
        return (b._matchPct ?? -1) - (a._matchPct ?? -1);
      }
      if (sortBy === "das") {
        return (b.big_money_alignment ?? -1) - (a.big_money_alignment ?? -1);
      }
      // prominence (default)
      return (b.prominence_score ?? 0) - (a.prominence_score ?? 0);
    });

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <div style={{ minHeight:"100vh", background:C.bg, paddingBottom:80, transform:"none", overflowX:"visible", overflowY:"visible" }}>
      <SeoHead social={false} />
      <style>{GLOBAL_STYLES}</style>

      <Nav />

      <div style={{ display: "flex", gap: 8, padding: "12px 16px 0", background: C.bg }}>
        <button
          type="button"
          onClick={() => {
            setSection("politicians");
            router.replace({ pathname: "/explore", query: searchTerm ? { q: searchTerm } : {} }, undefined, { shallow: true });
          }}
          style={{
            fontFamily: "var(--tl-sans)", fontSize: 13, letterSpacing: "0.08em", padding: "8px 16px", borderRadius: 20, cursor: "pointer",
            minHeight: isMobile ? 44 : undefined,
            background: section === "politicians" ? C.gold : "transparent",
            border: `1px solid ${C.gold}`,
            color: section === "politicians" ? "#0a0b0d" : C.gold,
          }}
        >
          Politicians
        </button>
        <button
          type="button"
          onClick={() => {
            setSection("media");
            router.replace({ pathname: "/explore", query: { section: "media" } }, undefined, { shallow: true });
          }}
          style={{
            fontFamily: "var(--tl-sans)", fontSize: 13, letterSpacing: "0.08em", padding: "8px 16px", borderRadius: 20, cursor: "pointer",
            minHeight: isMobile ? 44 : undefined,
            background: section === "media" ? C.gold : "transparent",
            border: `1px solid ${C.gold}`,
            color: section === "media" ? "#0a0b0d" : C.gold,
          }}
        >
          Media
        </button>
        <a
          href="/pacs"
          style={{
            fontFamily: "var(--tl-sans)", fontSize: 13, letterSpacing: "0.08em", padding: "8px 16px", borderRadius: 20,
            minHeight: isMobile ? 44 : undefined,
            background: "transparent",
            border: `1px solid ${C.gold}`,
            color: C.gold,
            textDecoration: "none",
            display: "inline-flex",
            alignItems: "center",
          }}
        >
          PACs
        </a>
      </div>

      {section === "media" ? <MediaExplore /> : (
      <>
      {/* ── Sticky filter bar ──────────────────────────────────────────────── */}
      <div style={{ position:"sticky", top:0, zIndex:100, background:C.bg, borderBottom:`1px solid ${C.border}`, padding:"12px 16px" }}>
        {/* Search */}
        <input
          type="text"
          placeholder="Search politicians..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          style={{ width:"100%", background:"#11131a", border:`1px solid ${C.border}`, borderRadius:8, padding:"10px 14px", color:C.parchment, fontFamily:"var(--tl-sans)", fontSize:14, outline:"none" }}
        />

        {/* Filter pills + sort — scrollable with right-fade hint */}
        <div style={{ position:"relative", marginTop:8 }}>
          <div className="tl-filter-row" style={{ paddingBottom:2, WebkitOverflowScrolling:"touch", scrollbarWidth:"none", msOverflowStyle:"none" }}>
          {/* Party */}
          {["All","D","R","I"].map(v => (
            <Pill key={v} label={v === "All" ? "All Parties" : v} active={partyFilter === v} onClick={() => setPartyFilter(v)} />
          ))}

          <div style={{ width:1, height:20, background:C.border, flexShrink:0, margin:"0 4px" }} />

          {/* Chamber */}
          {["All","Senate","House"].map(v => (
            <Pill key={v} label={v === "All" ? "All Chambers" : v} active={chamberFilter === v} onClick={() => setChamberFilter(v)} />
          ))}

          <div style={{ width:1, height:20, background:C.border, flexShrink:0, margin:"0 4px" }} />

          {/* State dropdown */}
          <select className="tl-filter-chip tl-state-select" value={stateFilter} onChange={e => setStateFilter(e.target.value)}
            style={{ fontFamily:"var(--tl-sans)", fontSize:12, letterSpacing:"0.08em", padding:"5px 28px 5px 10px", borderRadius:20, background:"transparent", border:`1px solid ${C.gold}`, color:C.gold, cursor:"pointer", flexShrink:0, outline:"none" }}>
            <option value="All States" style={{ background:C.card }}>All States</option>
            {US_STATES.map(s => <option key={s} value={s} style={{ background:C.card }}>{s}</option>)}
          </select>

          <div style={{ flex:1, minWidth:8 }} />

          {/* Sort stays together so the label does not wrap between buttons. */}
          <div className="tl-sort-group">
            <span className="tl-sort-label">Sort</span>
            <Pill label="Prominence" active={sortBy === "prominence"} onClick={() => setSortBy("prominence")} />
            <Pill label="Match %" active={sortBy === "match"} onClick={() => hasQuiz && setSortBy("match")} disabled={!hasQuiz} />
            <Pill label="Big-money" active={sortBy === "das"} onClick={() => setSortBy("das")} />
          </div>
          </div>
          {/* Right-edge scroll fade */}
          <div className="tl-filter-fade" style={{ position:"absolute", right:0, top:0, bottom:0, width:40, background:"linear-gradient(to right, transparent, #0a0b0d)", pointerEvents:"none", zIndex:2 }} />
        </div>
      </div>

      {/* ── Content ─────────────────────────────────────────────────────────── */}
      <div style={{ maxWidth:1100, margin:"0 auto", padding:16 }}>

        {/* Loading */}
        {loading && (
          <div style={{ display:"flex", flexWrap:"wrap", gap:16 }}>
            {[0,1,2,3,4,5].map(i => (
              <div key={i} style={{ width: isMobile ? "100%" : "calc(50% - 8px)" }}>
                <SkeletonCard />
              </div>
            ))}
          </div>
        )}

        {/* Error */}
        {!loading && error && (
          <div style={{ textAlign:"center", padding:"60px 24px" }}>
            <div style={{ fontFamily:"var(--tl-sans)", fontSize:18, color:C.parchment, marginBottom:12 }}>
              {error}
            </div>
            <button type="button" onClick={loadData}
              style={{ fontFamily:"var(--tl-sans)", fontSize:14, letterSpacing:"0.1em", padding:"10px 24px", background:C.gold, color:"#0a0b0d", border:"none", borderRadius:6, cursor:"pointer" }}>
              TRY AGAIN
            </button>
          </div>
        )}

        {/* Empty after filter */}
        {!loading && !error && processed.length === 0 && (
          <div style={{ textAlign:"center", padding:"60px 24px" }}>
            <div style={{ fontFamily:"var(--tl-sans)", fontSize:14, color:C.parchmentDim, marginBottom:16 }}>
              No politicians match your filters.
            </div>
            <button type="button" onClick={clearFilters}
              style={{ fontFamily:"var(--tl-sans)", fontSize:14, letterSpacing:"0.1em", padding:"10px 24px", background:"transparent", border:`1px solid ${C.gold}`, color:C.gold, borderRadius:6, cursor:"pointer" }}>
              CLEAR FILTERS
            </button>
          </div>
        )}

        {/* Results count */}
        {!loading && !error && processed.length > 0 && (
          <div style={{ fontFamily:"var(--tl-sans)", fontSize:11, color:C.parchmentDim, letterSpacing:"0.1em", marginBottom:12 }}>
            {processed.length} POLITICIAN{processed.length !== 1 ? "S" : ""}
          </div>
        )}

        {/* Cards grid */}
        {!loading && !error && processed.length > 0 && (
          <div style={{ display:"flex", flexWrap:"wrap", gap:16 }}>
            {processed.map(politician => (
              <div key={politician.id} style={{ width: isMobile ? "100%" : "calc(50% - 8px)" }}>
                <PoliticianCard
                  politician={politician}
                  quizScores={hasQuiz ? quizScores : null}
                  donationData={donationMap[politician.id] ?? null}
                  isMyRep={politician._isMyRep}
                  isFollowing={!!followingMap[politician.id]}
                  onFollowToggle={handleFollowToggle}
                  router={router}
                  authLoading={authLoading}
                />
              </div>
            ))}
          </div>
        )}
      </div>
      </>
      )}

    </div>
  );
}
