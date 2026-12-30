import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import supabase from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import Nav from "../../components/Nav";
import GroundlineCta from "../../components/GroundlineCta";
import { billHref } from "../../lib/billLinks";
import { PRIMARY, SECONDARY } from "../../lib/buttons";
import dasLib from "../../lib/das";
import CompareMePanel from "../../components/CompareMePanel";
import politicianMatch from "../../lib/politicianMatch";
import pillarScores from "../../lib/pillarScores";
import dualTracePreview from "../../lib/dualTracePreview";
import {
  SCORES_EVENT,
  mergeDisplayScores,
  readLocalScores,
} from "../../lib/userScoreStore";
import { DIMENSION_LABELS, donorIndustryLabel, issueKeyFromEvent, issueKeysFromEvent, presentIssueKeys } from "../../lib/issueLabels";
import { donorDisplayName } from "../../lib/donorDisplay";
import { partyPlaceLabel } from "../../lib/partyPlace";
import { formatDonorNamesClient } from "../../lib/formatDonorNamesClient";
import AlignmentScores from "../../components/AlignmentScores";
import { officialParty } from "../../lib/officialParty";
import serviceLabel from "../../lib/serviceLabel";

const { formerMemberLabel } = serviceLabel;

const { dasDisplay, DAS_NOTE } = dasLib;
const { politicianMatchPercent } = politicianMatch;
const { matchingVoteScores } = pillarScores;
const { previewDualTrace } = dualTracePreview;

const C = {
  bg:            "#0a0b0d",
  bgCard:        "#11131a",
  bgDeep:        "#0d0f14",
  gold:          "#c9a84c",
  goldDim:       "#8a6e30",
  goldBorder:    "rgba(201,168,76,0.35)",
  goldBorderDim: "rgba(201,168,76,0.12)",
  parchment:     "#e8dfc8",
  parchmentDim:  "#a89d88",
  green:         "#4ca87c",
  red:           "#c94c4c",
  blue:          "#4c78c9",
  purple:        "#8e4cc9",
  white:         "#ffffff",
};

const TABS = [
  { id: "receipt",    label: "The Receipt"     },
  { id: "throughline",label: "The Throughline" },
  { id: "compare",    label: "Compare Me"      },
  { id: "voting",     label: "Voting Record"   },
];

const DIMENSION_COLORS = {
  economic:"#c9a84c", healthcare:"#c94c78", climate:"#4ca87c",
  criminal:"#c97c4c", immigration:"#4c78c9", foreign:"#8e4cc9",
  education:"#c98e4c", freedom:"#4cc9c9", guns:"#c94c4c",
  housing:"#78c94c", tech:"#4c8ec9", voting:"#c94c9e",
};

const DIMS = Object.keys(DIMENSION_COLORS);

const GLOBAL_STYLES = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0a0b0d; }
  @keyframes tlTravel {
    0%   { left: 0; opacity: 1; }
    80%  { left: calc(100% - 10px); opacity: 1; }
    82%  { left: calc(100% - 10px); opacity: 0; }
    84%  { left: 0; opacity: 0; }
    100% { left: 0; opacity: 1; }
  }
  @keyframes dotPulse {
    0%   { transform: scale(1); opacity: 1; }
    50%  { transform: scale(1.6); opacity: 0.5; }
    100% { transform: scale(1); opacity: 1; }
  }
  @keyframes thumbDraw {
    from { stroke-dashoffset: 1400; }
    to   { stroke-dashoffset: 0; }
  }
  @keyframes fadeSlideIn {
    from { opacity: 0; transform: translateY(10px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  .tl-pol-tabs { display: flex; overflow-x: auto; padding: 0 12px; gap: 0; ms-overflow-style: none; scrollbar-width: none; }
  .tl-pol-tabs button { font-family: var(--tl-sans); font-weight: 700; font-size: 13px; letter-spacing: 0.08em; padding: 12px 16px; background: transparent; border: none; cursor: pointer; white-space: nowrap; }
  .tl-issue-filters { display: flex; flex-wrap: wrap; gap: 0; margin-bottom: 16px; border-bottom: 1px solid rgba(201,168,76,0.12); }
  .tl-match-pager { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
  .tl-match-pager button { min-height: 44px; min-width: 88px; }
  @media (max-width: 768px) {
    .tl-pol-tabs { padding: 0 8px; flex-wrap: wrap; overflow: visible; }
    .tl-pol-tabs button { font-size: 11px; letter-spacing: 0.04em; padding: 12px 10px; min-height: 44px; }
    .tl-match-pager { gap: 8px; }
    .tl-match-pager button { min-width: 76px; padding-left: 10px; padding-right: 10px; }
    .tl-compare-prints { grid-template-columns: 1fr !important; }
    .tl-sticky-das { display: none; }
  }
`;

function dasColor(score) {
  if (score == null) return C.parchmentDim;
  return C.gold;
}
function avgDonationColor(avg) {
  if (!avg) return C.parchmentDim;
  if (avg < 50)  return C.green;
  if (avg < 500) return C.gold;
  return C.red;
}

function formatAmount(amt) {
  if (amt == null) return "—";
  if (amt >= 1000000) return `$${(amt / 1000000).toFixed(1)}M`;
  if (amt >= 1000)    return `$${(amt / 1000).toFixed(0)}K`;
  return `$${Number(amt).toLocaleString()}`;
}

function formatCoverage(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr.length === 10 ? `${dateStr}T12:00:00Z` : dateStr);
  if (isNaN(d)) return null;
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
}

function formatDate(dateStr) {
  if (!dateStr) return "Unknown date";
  const d = new Date(dateStr);
  if (isNaN(d)) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

const btnWhite    = { fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 13, letterSpacing: "0.1em", color: "#0a0b0d", backgroundColor: "#ffffff", border: "2px solid #ffffff", borderRadius: 2, padding: "7px 16px", cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap" };
const btnGold     = { fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13, letterSpacing: "0.1em", color: "#0a0b0d", backgroundColor: C.gold, border: `2px solid ${C.gold}`, borderRadius: 2, padding: "7px 16px", cursor: "pointer" };
const btnFollowing = { fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13, letterSpacing: "0.1em", color: C.green, backgroundColor: "rgba(76,168,124,0.1)", border: `2px solid ${C.green}`, borderRadius: 2, padding: "7px 16px", cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap" };

function sinkHover(e)  { e.currentTarget.style.transform = "scale(0.96)"; e.currentTarget.style.boxShadow = "inset 0 2px 5px rgba(0,0,0,0.25)"; }
function sinkLeave(e)  { e.currentTarget.style.transform = "scale(1)";    e.currentTarget.style.boxShadow = "none"; }

function computeMatch(userScores, polScores) {
  return politicianMatchPercent(userScores, polScores);
}

function ThumbprintOverlay({ userScores, polScores, size = 220 }) {
  const cx = size / 2, cy = size / 2, r = size * 0.38;

  const pointsFor = (scores) => {
    if (!scores) return [];
    const pts = [];
    DIMS.forEach((dim, i) => {
      const score = scores[dim];
      if (score == null || Number.isNaN(Number(score))) return;
      const angle = (Math.PI * 2 * i) / DIMS.length - Math.PI / 2;
      const rad = (Number(score) / 100) * r;
      pts.push([cx + rad * Math.cos(angle), cy + rad * Math.sin(angle)]);
    });
    return pts;
  };
  const userPts = pointsFor(userScores);
  const polPts = pointsFor(polScores);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {[0.25,0.5,0.75,1.0].map(ring => {
        const rp = DIMS.map((_,i) => { const a=(Math.PI*2*i)/DIMS.length-Math.PI/2; return [cx+ring*r*Math.cos(a),cy+ring*r*Math.sin(a)]; });
        return <polygon key={ring} points={rp.map(p=>p.join(",")).join(" ")} fill="none" stroke="rgba(201,168,76,0.07)" strokeWidth="1"/>;
      })}
      {DIMS.map((_,i) => { const a=(Math.PI*2*i)/DIMS.length-Math.PI/2; return <line key={i} x1={cx} y1={cy} x2={cx+r*Math.cos(a)} y2={cy+r*Math.sin(a)} stroke="rgba(201,168,76,0.08)" strokeWidth="1"/>; })}
      {polPts.length >= 3 && <polygon points={polPts.map(p=>p.join(",")).join(" ")} fill="rgba(201,76,76,0.08)" stroke="rgba(201,76,76,0.5)" strokeWidth="1.5" strokeLinejoin="round"/>}
      {userPts.length >= 3 && <polygon points={userPts.map(p=>p.join(",")).join(" ")} fill="rgba(76,168,124,0.1)" stroke="#4ca87c" strokeWidth="2" strokeLinejoin="round"
        style={{ strokeDasharray:1400, strokeDashoffset:1400, animation:"thumbDraw 1.8s ease forwards 0.3s" }}/>}
      {DIMS.map((dim,i) => { const a=(Math.PI*2*i)/DIMS.length-Math.PI/2; const lr=r+20; return (
        <text key={dim} x={cx+lr*Math.cos(a)} y={cy+lr*Math.sin(a)} textAnchor="middle" dominantBaseline="middle"
          fontSize="7" fontFamily="var(--tl-sans)" fontWeight="700" fill={DIMENSION_COLORS[dim]} opacity={0.7}
        >{dim.slice(0,3).toUpperCase()}</text>
      );})}
    </svg>
  );
}

// ── Empty state shared component ─────────────────────────────────────────────
function EmptyState({ icon, title, body }) {
  return (
    <div style={{ padding: "48px 24px", textAlign: "center", animation: "fadeSlideIn 0.4s ease forwards" }}>
      <div style={{ fontSize: 36, marginBottom: 16 }}>{icon}</div>
      <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 20, color: C.parchmentDim, marginBottom: 10 }}>{title}</div>
      <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, lineHeight: 1.7, maxWidth: 340, margin: "0 auto" }}>{body}</div>
    </div>
  );
}

// ── Tab: The Receipt ──────────────────────────────────────────────────────────
// Groups throughline_events by donor_pac_name, sums amounts, shows top donors
function TabReceipt({ politicianId }) {
  const [donors, setDonors]   = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!politicianId) return;
    setLoading(true);

    supabase
      .from("throughline_events")
      .select("donor_pac_name, donor_industry, donation_amount, donation_date, dimension, donor_name")
      .eq("politician_id", politicianId)
      .then(async ({ data, error }) => {
        if (error || !data || data.length === 0) {
          setDonors([]);
          setLoading(false);
          return;
        }
        const formatted = await formatDonorNamesClient(data.flatMap((row) => [row.donor_pac_name, row.donor_name]));
        data = data.map((row) => ({
          ...row,
          donor_pac_name: formatted[row.donor_pac_name] || row.donor_pac_name,
          donor_name: formatted[row.donor_name] || row.donor_name,
        }));

        // The same gift is copied onto every matched vote. Count each dated amount once.
        const grouped = {};
        const seenGifts = new Set();
        data.forEach(row => {
          const key = donorDisplayName(row);
          if (!grouped[key]) {
            grouped[key] = {
              pac:        key,
              industry:   donorIndustryLabel(row.donor_industry),
              dimension:  row.dimension || null,
              amount:     0,
              eventCount: 0,
            };
          } else if (!grouped[key].industry) {
            grouped[key].industry = donorIndustryLabel(row.donor_industry);
          }
          const giftKey = `${key}|${row.donation_date || ""}|${row.donation_amount || 0}`;
          if (!seenGifts.has(giftKey)) {
            seenGifts.add(giftKey);
            grouped[key].amount += row.donation_amount || 0;
          }
          grouped[key].eventCount += 1;
        });

        // Sort by amount desc, take top 10
        const sorted = Object.values(grouped)
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 10);

        setDonors(sorted);
        setLoading(false);
      });
  }, [politicianId]);

  if (loading) {
    return (
      <div style={{ padding: "40px 0", textAlign: "center", fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchmentDim }}>
        Loading donor data…
      </div>
    );
  }

  if (donors.length === 0) {
    return (
      <EmptyState
        icon={<svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="#c9a84c" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14,2 14,8 20,8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10,9 9,9 8,9"/></svg>}
        title="No Receipts Yet"
        body="No matched donor votes are on file for this member yet."
      />
    );
  }

  const total = donors.reduce((s, d) => s + d.amount, 0);

  return (
    <div style={{ padding: "0 0 40px", animation: "fadeSlideIn 0.4s ease forwards" }}>
      <div style={{ marginBottom: 24 }}>
        {donors.map((d, i) => {
          const color = d.dimension ? DIMENSION_COLORS[d.dimension] : C.goldDim;
          return (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 0, borderBottom: `1px solid ${C.goldBorderDim}`, cursor: "pointer" }}
              onMouseEnter={e => e.currentTarget.style.background = "#161922"}
              onMouseLeave={e => e.currentTarget.style.background = "transparent"}
            >
              <div style={{ width: 4, alignSelf: "stretch", background: color, flexShrink: 0 }} />
              <div style={{ flex: 1, padding: "14px 14px 14px 12px" }}>
                <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12 }}>
                  <div>
                    <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 15, color: C.parchment, marginBottom: 2 }}>{d.pac}</div>
                    {d.industry ? <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color, marginBottom: 4 }}>{d.industry}</div> : null}
                    <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, lineHeight: 1.5 }}>
                      {d.eventCount} donation-vote {d.eventCount === 1 ? "match" : "matches"} tracked
                    </div>
                  </div>
                  <div style={{ fontFamily: "var(--tl-mono)", fontWeight: 600, fontSize: 20, color: C.gold, flexShrink: 0 }}>{formatAmount(d.amount)}</div>
                </div>
              </div>
              <div style={{ padding: "14px 14px 14px 0", color: C.parchmentDim, fontSize: 14 }}>›</div>
            </div>
          );
        })}
      </div>

      <div style={{ background: C.bgDeep, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2, padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
          <div style={{ fontFamily: "var(--tl-mono)", fontSize: 11, color: C.parchmentDim, letterSpacing: "0.1em", textTransform: "uppercase" }}>Top {donors.length} Donor Total</div>
          <div style={{ fontFamily: "var(--tl-mono)", fontWeight: 600, fontSize: 28, color: C.gold }}>{formatAmount(total)}</div>
        </div>
        <div style={{ fontFamily: "var(--tl-sans)", fontStyle: "italic", fontSize: 15, color: C.parchmentDim, lineHeight: 1.5 }}>
          PAC contributions matched to roll-call votes from FEC bulk data.
        </div>
      </div>

      <div style={{ display: "flex", gap: 12, marginTop: 20, paddingTop: 16, borderTop: `1px solid ${C.goldBorderDim}` }}>
        {[{ icon: "🔗", label: "Copy link" }, { icon: "↑", label: "Share" }, { icon: "↓", label: "Save image" }, { icon: "📄", label: "Export PDF", premium: true }].map(a => (
          <button key={a.label} title={a.label}
            style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 11, letterSpacing: "0.1em", color: a.premium ? C.gold : C.parchmentDim, background: "transparent", border: `1px solid ${a.premium ? C.goldBorder : "rgba(255,255,255,0.1)"}`, borderRadius: 2, padding: "7px 12px", cursor: "pointer" }}
          >{a.icon} {a.label.toUpperCase()}</button>
        ))}
      </div>
    </div>
  );
}

// ── Tab: The Throughline ──────────────────────────────────────────────────────
// Shows full event detail: PAC → donation date → vote date → how voted → impact
function TabThroughline({ politicianId }) {
  const router = useRouter();
  const [events, setEvents]   = useState([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState(null);

  useEffect(() => {
    if (!politicianId) return;
    setLoading(true);

    supabase
      .from("throughline_events")
      .select(`
        id,
        donor_pac_name,
        donor_name,
        donor_industry,
        donor_mission,
        donor_goal,
        donation_amount,
        donation_date,
        bill_name,
        bill_section,
        bill_id,
        bill_link,
        source_url,
        vote_date,
        days_between,
        how_voted,
        vote_impact,
        relevant_excerpt,
        throughline_summary,
        dimension,
        issue_tags,
        corruption_contribution
      `)
      .eq("politician_id", politicianId)
      .order("corruption_contribution", { ascending: false })
      .limit(50)
      .then(async ({ data, error }) => {
        if (error || !data || data.length === 0) { setEvents([]); setLoading(false); return; }
        const formatted = await formatDonorNamesClient(data.flatMap((row) => [row.donor_pac_name, row.donor_name]));
        setEvents(data.map((row) => ({
          ...row,
          donor_pac_name: formatted[row.donor_pac_name] || row.donor_pac_name,
          donor_name: formatted[row.donor_name] || row.donor_name,
        })));
        setLoading(false);
        setActiveIdx(0);
      });
  }, [politicianId]);

  if (loading) {
    return (
      <div style={{ padding: "40px 0", textAlign: "center", fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchmentDim }}>
        Loading throughlines…
      </div>
    );
  }

  if (events.length === 0) {
    return (
      <EmptyState
        icon={<svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="#c9a84c" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12,5 19,12 12,19"/></svg>}
        title="No Throughlines Drawn Yet"
        body="No matched votes are on file for this member yet."
      />
    );
  }

  const presentIssues = presentIssueKeys(events);
  const filtered = filter ? events.filter((event) => issueKeysFromEvent(event).includes(filter)) : events;

  // Clamp activeIdx if filter changed
  const safeIdx = Math.min(activeIdx, filtered.length - 1);
  const tl = filtered[safeIdx] || filtered[0];
  if (!tl) return null;

  const pacName = donorDisplayName(tl);
  const industry   = donorIndustryLabel(tl.donor_industry);
  const issueKey   = issueKeyFromEvent(tl);
  const color      = issueKey ? DIMENSION_COLORS[issueKey] : C.gold;
  const shortDonor = pacName.length > 32 ? `${pacName.slice(0, 31).trimEnd()}…` : pacName;
  const howVoted   = tl.how_voted || "—";
  const voteColor  = ["yea","yes"].includes((howVoted).toLowerCase()) ? C.green : C.red;
  const days       = tl.days_between != null ? Math.abs(tl.days_between) : null;
  const billUrl   = billHref(tl.bill_link, tl.source_url);

  return (
    <div style={{ paddingBottom: 40, animation: "fadeSlideIn 0.4s ease forwards" }}>

      {/* Issue filter tabs */}
      {presentIssues.length > 1 && (
        <div className="tl-issue-filters">
          <button onClick={() => { setFilter(null); setActiveIdx(0); }}
            style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 12, letterSpacing: "0.1em", padding: "10px 14px", background: "transparent", border: "none", cursor: "pointer", borderBottom: !filter ? `2px solid ${C.gold}` : "2px solid transparent", color: !filter ? C.gold : C.parchmentDim, whiteSpace: "nowrap" }}>
            ALL
          </button>
          {presentIssues.map((issue) => (
            <button key={issue} onClick={() => { setFilter(issue === filter ? null : issue); setActiveIdx(0); }}
              style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 12, letterSpacing: "0.1em", padding: "10px 14px", background: "transparent", border: "none", cursor: "pointer", borderBottom: filter === issue ? `2px solid ${DIMENSION_COLORS[issue]}` : "2px solid transparent", color: filter === issue ? DIMENSION_COLORS[issue] : C.parchmentDim, whiteSpace: "nowrap" }}>
              {(DIMENSION_LABELS[issue] || issue).toUpperCase()}
            </button>
          ))}
        </div>
      )}

      {filtered.length > 1 && (
        <div className="tl-match-pager">
          <button
            type="button"
            onClick={() => setActiveIdx(Math.max(0, safeIdx - 1))}
            disabled={safeIdx <= 0}
            style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 12, letterSpacing: "0.08em", padding: "10px 14px", background: "transparent", border: `1px solid ${safeIdx <= 0 ? C.goldBorderDim : C.goldBorder}`, color: safeIdx <= 0 ? C.parchmentDim : C.gold, cursor: safeIdx <= 0 ? "default" : "pointer", opacity: safeIdx <= 0 ? 0.45 : 1 }}
          >
            Previous
          </button>
          <div style={{ textAlign: "center", minWidth: 0, flex: 1 }}>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 14, color: C.parchment }}>
              {safeIdx + 1} of {filtered.length}
            </div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim, marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {shortDonor} · {formatDate(tl.donation_date)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveIdx(Math.min(filtered.length - 1, safeIdx + 1))}
            disabled={safeIdx >= filtered.length - 1}
            style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 12, letterSpacing: "0.08em", padding: "10px 14px", background: "transparent", border: `1px solid ${safeIdx >= filtered.length - 1 ? C.goldBorderDim : C.goldBorder}`, color: safeIdx >= filtered.length - 1 ? C.parchmentDim : C.gold, cursor: safeIdx >= filtered.length - 1 ? "default" : "pointer", opacity: safeIdx >= filtered.length - 1 ? 0.45 : 1 }}
          >
            Next
          </button>
        </div>
      )}

      {/* PAC info card */}
      <div style={{ background: C.bgDeep, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2, padding: 16, marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 18, color: C.parchment }}>{pacName}</div>
          {industry ? <div style={{ fontFamily: "var(--tl-mono)", fontWeight: 600, fontSize: 10, letterSpacing: "0.08em", textTransform: "uppercase", padding: "3px 8px", borderRadius: 2, background: color + "22", color, border: `1px solid ${color}44` }}>{industry}</div> : null}
        </div>
        <div style={{ fontFamily: "var(--tl-mono)", fontWeight: 600, fontSize: 22, color: C.gold, marginBottom: 8 }}>
          {formatAmount(tl.donation_amount)} donated
        </div>
        {tl.donor_mission && (
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, lineHeight: 1.6, marginBottom: 6 }}>{tl.donor_mission}</div>
        )}
        {tl.donor_goal && (
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchment, lineHeight: 1.6 }}><strong>What they wanted:</strong> {tl.donor_goal}</div>
        )}
      </div>

      {/* Timeline animation */}
      <div style={{ background: C.bgDeep, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2, padding: "20px 16px", marginBottom: 20 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 0, position: "relative", marginBottom: 8 }}>
          <div style={{ textAlign: "center", flexShrink: 0 }}>
            <div style={{ width: 12, height: 12, borderRadius: "50%", background: C.gold, margin: "0 auto 6px" }} />
            <div style={{ fontFamily: "var(--tl-mono)", fontSize: 9, letterSpacing: "0.12em", color: C.parchmentDim, textTransform: "uppercase" }}>Donation</div>
            <div style={{ fontFamily: "var(--tl-mono)", fontSize: 12, color: C.parchment }}>{formatDate(tl.donation_date)}</div>
          </div>
          <div style={{ flex: 1, position: "relative", height: 2, background: "rgba(201,168,76,0.2)", margin: "0 12px" }}>
            <div style={{ position: "absolute", top: -4, width: 10, height: 10, borderRadius: "50%", background: C.gold, animation: "tlTravel 3s ease-in-out infinite" }} />
            {days !== null && (
              <div style={{ position: "absolute", top: -20, left: "50%", transform: "translateX(-50%)", fontFamily: "var(--tl-mono)", fontWeight: 600, fontSize: 12, color: C.gold, whiteSpace: "nowrap" }}>
                {days} DAYS LATER
              </div>
            )}
          </div>
          <div style={{ textAlign: "center", flexShrink: 0 }}>
            <div style={{ width: 12, height: 12, borderRadius: "50%", background: voteColor, margin: "0 auto 6px", animation: "dotPulse 1.5s ease-in-out 3.2s 3" }} />
            <div style={{ fontFamily: "var(--tl-mono)", fontSize: 9, letterSpacing: "0.12em", color: C.parchmentDim, textTransform: "uppercase" }}>Vote cast</div>
            <div style={{ fontFamily: "var(--tl-mono)", fontSize: 12, color: C.parchment }}>{formatDate(tl.vote_date)}</div>
          </div>
        </div>
      </div>

      {/* Bill + vote card */}
      <div style={{ background: C.bgDeep, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2, padding: 16, marginBottom: 20 }}>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 17, color: C.parchment, marginBottom: 4 }}>
          {tl.bill_name || "Unknown Bill"}
        </div>
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, marginBottom: 12, lineHeight: 1.5 }}>
          <span style={{ fontFamily: "var(--tl-mono)", fontSize: 12 }}>
            {[tl.bill_section, tl.bill_id, formatDate(tl.vote_date)].filter(Boolean).join(" · ")}
          </span>
          {billUrl && (
            <> · <a href={billUrl} target="_blank" rel="noopener noreferrer" style={{ color: C.gold, textDecoration: "none" }}>View bill ↗</a></>
          )}
        </div>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 28, color: voteColor, marginBottom: 12 }}>
          VOTED {howVoted.toUpperCase()}
        </div>
        {tl.vote_impact && (
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchment, lineHeight: 1.6, marginBottom: 14 }}>{tl.vote_impact}</div>
        )}
        {tl.relevant_excerpt && (
          <div style={{ borderLeft: `3px solid ${C.gold}`, paddingLeft: 12, fontFamily: "var(--tl-sans)", fontStyle: "italic", fontSize: 15, color: C.parchmentDim, lineHeight: 1.6 }}>{tl.relevant_excerpt}</div>
        )}
      </div>

      {/* Narrative + DAS contribution */}
      {(tl.throughline_summary || tl.corruption_contribution) && (
        <div style={{ borderLeft: `3px solid ${C.gold}`, background: C.bgDeep, padding: 16, borderRadius: "0 2px 2px 0", marginBottom: 12 }}>
          {tl.throughline_summary && (
            <div style={{ fontFamily: "var(--tl-sans)", fontStyle: "italic", fontSize: 15, color: C.parchment, lineHeight: 1.75, marginBottom: tl.corruption_contribution ? 12 : 0 }}>
              {tl.throughline_summary}
            </div>
          )}
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, lineHeight: 1.5 }}>
            {DAS_NOTE}
          </div>
        </div>
      )}

      {/* View Receipt deep link */}
      {tl.id && (
        <div style={{ marginTop: 16, marginBottom: 4 }}>
          <button
            onClick={() => router.push(`/receipt/${tl.id}`)}
            style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13, letterSpacing: "0.12em", color: C.gold, background: "transparent", border: `1px solid ${C.goldBorder}`, borderRadius: 2, padding: "8px 18px", cursor: "pointer" }}
            onMouseEnter={e => { e.currentTarget.style.background = "rgba(201,168,76,0.08)"; }}
            onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
          >
            VIEW RECEIPT →
          </button>
        </div>
      )}

    </div>
  );
}

// ── Tab: Compare Me ───────────────────────────────────────────────────────────
function TabCompare({ politician, dualTrace }) {
  return <CompareMePanel politician={politician} dualTrace={dualTrace} />;
}

// ── Tab: Voting Record ────────────────────────────────────────────────────────
// Deduplicates votes by bill_id + how_voted from real throughline_events
function TabVoting({ politicianId }) {
  const [votes, setVotes]     = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter]   = useState(null);

  useEffect(() => {
    if (!politicianId) return;
    setLoading(true);

    Promise.all([
      supabase
        .from("throughline_events")
        .select("bill_name, bill_id, bill_link, source_url, vote_date, how_voted, dimension, vote_impact")
        .eq("politician_id", politicianId)
        .not("bill_name", "is", null)
        .not("how_voted", "is", null)
        .order("vote_date", { ascending: false }),
      supabase
        .from("bill_votes")
        .select("bill_title, bill_id, source_url, vote_date, voted_at, how_voted, vote_position")
        .eq("politician_id", politicianId)
        .order("voted_at", { ascending: false }),
    ]).then(([events, stored]) => {
        const data = (events.data && events.data.length)
          ? events.data
          : (stored.data || []).map((row) => ({
            bill_name: row.bill_title || "Recorded vote",
            bill_id: row.bill_id,
            bill_link: null,
            source_url: row.source_url,
            vote_date: row.vote_date || String(row.voted_at || "").slice(0, 10),
            how_voted: row.how_voted || row.vote_position,
            dimension: null,
            vote_impact: null,
          })).filter((row) => row.how_voted);
        if (!data.length) { setVotes([]); setLoading(false); return; }

        // Deduplicate: one row per unique bill + vote combo
        const seen = new Set();
        const deduped = [];
        data.forEach(row => {
          const key = `${row.bill_id || row.bill_name}::${row.how_voted}`;
          if (!seen.has(key)) {
            seen.add(key);
            deduped.push(row);
          }
        });

        setVotes(deduped);
        setLoading(false);
      });
  }, [politicianId]);

  if (loading) {
    return (
      <div style={{ padding: "40px 0", textAlign: "center", fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchmentDim }}>
        Loading voting record…
      </div>
    );
  }

  if (votes.length === 0) {
    return (
      <EmptyState
        icon={<svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="#c9a84c" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h10M7 13h6"/></svg>}
        title="No Votes on Record Yet"
        body="No stored votes are on file for this member yet."
      />
    );
  }

  const presentDims = [...new Set(votes.map(v => v.dimension).filter(Boolean))];
  const filtered = filter ? votes.filter(v => v.dimension === filter) : votes;

  return (
    <div style={{ paddingBottom: 40, animation: "fadeSlideIn 0.4s ease forwards" }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 20 }}>
        <button onClick={() => setFilter(null)}
          style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 11, letterSpacing: "0.1em", padding: "5px 12px", borderRadius: 2, border: `1px solid ${filter === null ? C.gold : C.goldBorderDim}`, background: filter === null ? "rgba(201,168,76,0.12)" : "transparent", color: filter === null ? C.gold : C.parchmentDim, cursor: "pointer" }}>
          ALL
        </button>
        {presentDims.map(d => (
          <button key={d} onClick={() => setFilter(d === filter ? null : d)}
            style={{ fontFamily: "var(--tl-mono)", fontWeight: 700, fontSize: 11, letterSpacing: "0.1em", padding: "5px 12px", borderRadius: 2, border: `1px solid ${filter === d ? DIMENSION_COLORS[d] : C.goldBorderDim}`, background: filter === d ? DIMENSION_COLORS[d] + "22" : "transparent", color: filter === d ? DIMENSION_COLORS[d] : C.parchmentDim, cursor: "pointer", textTransform: "uppercase" }}>
            {d}
          </button>
        ))}
      </div>

      <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim, marginBottom: 16 }}>
        {filtered.length} {filtered.length === 1 ? "vote" : "votes"} tracked
      </div>

      {filtered.map((v, i) => {
        const isYea = ["yea", "yes"].includes((v.how_voted || "").toLowerCase());
        const voteColor = isYea ? C.green : C.red;
        const dimColor = v.dimension ? DIMENSION_COLORS[v.dimension] : C.goldDim;
        const voteUrl = billHref(v.bill_link, v.source_url);

        return (
          <div key={i} style={{ display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 0", borderBottom: `1px solid ${C.goldBorderDim}` }}>
            <div style={{ fontFamily: "var(--tl-mono)", fontWeight: 600, fontSize: 13, color: voteColor, width: 50, flexShrink: 0 }}>
              {isYea ? "YEA" : "NAY"}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 15, color: C.parchment, marginBottom: 3 }}>
                {voteUrl
                  ? <a href={voteUrl} target="_blank" rel="noopener noreferrer" style={{ color: C.parchment, textDecoration: "none" }}>{v.bill_name}</a>
                  : v.bill_name
                }
              </div>
              <div style={{ fontFamily: "var(--tl-mono)", fontSize: 12, color: C.parchmentDim, marginBottom: v.vote_impact ? 4 : 0 }}>
                {v.bill_id && <span>{v.bill_id} · </span>}{formatDate(v.vote_date)}
              </div>
              {v.vote_impact && (
                <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, lineHeight: 1.5 }}>{v.vote_impact}</div>
              )}
            </div>
            {v.dimension && (
              <div style={{ marginLeft: "auto", fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.1em", padding: "3px 8px", borderRadius: 2, background: dimColor + "18", color: dimColor, border: `1px solid ${dimColor}44`, whiteSpace: "nowrap", flexShrink: 0, textTransform: "uppercase" }}>
                {v.dimension}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function moneyLabel(amount) {
  const n = Number(amount) || 0;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n)}`;
}

function MemberMoneySplit({ split }) {
  const total = Number(split?.total) || 0;
  const rows = [
    ["Small-dollar gifts", split?.smallDollar, "Committee gifts averaging under $200. Individual contributions are not in these records."],
    ["PAC money", split?.pac, "Committee contributions recorded as PAC gifts of $200 or more on average."],
    ["Party money", split?.party, "Party committee spending, including coordinated spending, recorded for this member."],
    ["Outside money", split?.outside, "Independent expenditures and Super PAC spending recorded for this member."],
    ["Undisclosed committees", split?.undisclosed, "Committee money whose donor source is not disclosed in these records."],
    ["Unclassified committees", split?.unclassified, "Committee gifts whose type is not classified in these records."],
  ].filter(([label, amount]) => (label !== "Unclassified committees" && label !== "Party money") || Number(amount) > 0);
  return (
    <div style={{ padding: "0 20px 16px" }}>
      <div style={{ background: C.bgCard, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2, padding: 16 }}>
        <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: C.gold, marginBottom: 8 }}>Where the recorded money comes from</div>
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchment, lineHeight: 1.5, marginBottom: 12 }}>
          This split uses committee records only. It is not a full campaign-finance total.
        </div>
        {rows.map(([label, amount, note]) => {
          const value = Number(amount) || 0;
          const pct = total > 0 ? Math.round((value / total) * 100) : 0;
          return (
            <div key={label} style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchment }}>
                <span>{label}</span>
                <span style={{ fontFamily: "var(--tl-mono)", color: C.gold }}>{moneyLabel(value)}</span>
              </div>
              <div style={{ height: 6, background: "rgba(201,168,76,0.12)", marginTop: 6 }}>
                <div style={{ width: `${pct}%`, height: "100%", background: C.gold }} />
              </div>
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchment, marginTop: 4 }}>{note}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function PoliticianPage({ politician, dualTrace }) {
  const router = useRouter();
  const { user, profile, openAuthModal, followPolitician, unfollowPolitician, isFollowingPolitician, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState("receipt");
  const [isSticky, setIsSticky]   = useState(false);
  const [localScores, setLocalScores] = useState({});
  const heroRef = useRef(null);
  const tabBarRef = useRef(null);

  // Real avg donation from throughline_events
  const [avgDonation, setAvgDonation] = useState(null);
  const [latestDonation, setLatestDonation] = useState(null);
  const [moneySplit, setMoneySplit] = useState(null);
  useEffect(() => {
    if (!politician?.id) return;
    supabase
      .from("throughline_events")
      .select("donation_amount, donation_date")
      .eq("politician_id", politician.id)
      .then(({ data }) => {
        if (!data || data.length === 0) return;
        const amounts = data.map(r => r.donation_amount).filter(n => n != null);
        if (amounts.length) {
          setAvgDonation(Math.round(amounts.reduce((s, n) => s + n, 0) / amounts.length));
        }
        const dates = data.map(r => r.donation_date).filter(Boolean).sort();
        if (dates.length) setLatestDonation(dates[dates.length - 1]);
      });
    supabase
      .from("pac_donors")
      .select("latest_date")
      .eq("politician_id", politician.id)
      .order("latest_date", { ascending: false })
      .limit(1)
      .then(({ data }) => {
        if (data?.[0]?.latest_date) setLatestDonation((current) => current || data[0].latest_date);
      });
  }, [politician?.id]);

  useEffect(() => {
    if (!politician?.id) return;
    let cancelled = false;
    fetch(`/api/member-money?politician_id=${encodeURIComponent(politician.id)}`)
      .then((res) => res.json())
      .then((data) => { if (!cancelled) setMoneySplit(data?.split || null); })
      .catch(() => { if (!cancelled) setMoneySplit(null); });
    return () => { cancelled = true; };
  }, [politician?.id]);

  useEffect(() => {
    const sync = () => setLocalScores(readLocalScores());
    sync();
    window.addEventListener(SCORES_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SCORES_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const userScores = mergeDisplayScores(profile, localScores);

  const polScores = matchingVoteScores(politician, dualTrace?.pillarRows || []);

  const hasPolScores = polScores && Object.values(polScores).some(v => v != null);
  const matchPct = userScores && hasPolScores ? computeMatch(userScores, polScores) : null;

  useEffect(() => {
    const bar = tabBarRef.current;
    if (!bar) return;
    const active = bar.querySelector(`[data-tab="${activeTab}"]`);
    if (active && typeof active.scrollIntoView === "function") {
      active.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
    }
  }, [activeTab]);

  useEffect(() => {
    const onScroll = () => { if (heroRef.current) setIsSticky(window.scrollY > heroRef.current.offsetHeight - 80); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (router.isFallback) return <div style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", color: C.parchment, fontFamily: "var(--tl-sans)", fontSize: 18 }}>LOADING…</div>;

  if (!politician) {
    return (
      <div style={{ background: C.bg, minHeight: "100vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, padding: 24 }}>
        <style>{GLOBAL_STYLES}</style>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 32, color: C.parchment }}>NOT FOUND</div>
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchmentDim, textAlign: "center" }}>This politician isn't in our database yet.</div>
        <button onClick={() => router.push("/explore")} style={btnGold} onMouseEnter={sinkHover} onMouseLeave={sinkLeave}>← BACK TO EXPLORE</button>
      </div>
    );
  }

  const { name, party, state, chamber, donor_alignment_score, bioguide_id, slug } = politician;
  const official = officialParty(bioguide_id, party);
  const partyColor = official === "Democrat" || official === "D" ? C.blue : official === "Republican" || official === "R" ? C.red : C.purple;
  const partyLabel = partyPlaceLabel(official, "").replace(/ · $/, "") || official;
  const initials   = name.split(" ").map(w => w[0]).slice(0, 2).join("");
  const photoUrl   = bioguide_id ? `https://bioguide.congress.gov/bioguide/photo/${bioguide_id[0]}/${bioguide_id}.jpg` : null;
  const dasView     = dasDisplay(politician);
  const das         = dasView.ready ? dasView.score : null;
  const following  = isFollowingPolitician(politician.id);

  const handleFollow = async () => { if (following) await unfollowPolitician(politician.id); else await followPolitician(politician.id); };

  const followButton = following
    ? <button style={btnFollowing} onClick={handleFollow}>✓ FOLLOWING</button>
    : <button style={btnWhite} onMouseEnter={sinkHover} onMouseLeave={sinkLeave} onClick={handleFollow}>+ FOLLOW</button>;

  return (
    <>
      <Head>
        <title>{name} · Throughline</title>
        <meta name="description" content={`Track ${name}'s donor relationships and voting record.`} />
      </Head>
      <style>{GLOBAL_STYLES}</style>
      <div style={{ background: C.bg, color: C.parchment, fontFamily: "var(--tl-sans)", minHeight: "100vh" }}>

        <Nav />

        {/* STICKY HEADER */}
        <div style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 200, background: C.bgCard, borderBottom: `1px solid ${C.goldBorderDim}`, transform: isSticky ? "translateY(0)" : "translateY(-100%)", transition: "transform 0.25s ease", padding: "10px 20px", display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ width: 36, height: 36, borderRadius: "50%", background: partyColor + "33", color: partyColor, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 13, flexShrink: 0, overflow: "hidden" }}>
            {photoUrl ? <img src={photoUrl} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={e => { e.target.style.display = "none"; }} /> : initials}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 16, color: C.parchment, lineHeight: 1, marginBottom: 2 }}>{name}</div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim }}>{partyLabel} · {state} · {chamber}</div>
          </div>
          {politician.big_money_alignment != null && (
            <div className="tl-sticky-das" style={{ textAlign: "center", flexShrink: 0 }}>
              <div style={{ fontFamily: "var(--tl-mono)", fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", color: C.parchmentDim }}>Big-money</div>
              <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 20, color: "#f07167", lineHeight: 1 }}>{politician.big_money_alignment}</div>
            </div>
          )}
          {isSticky ? followButton : null}
        </div>

        {/* HERO */}
        <div ref={heroRef} style={{ position: "relative", minHeight: 280, background: C.bgCard, overflow: "hidden" }}>
          {photoUrl && <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}><img src={photoUrl} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top", opacity: 0.35 }} onError={e => e.target.style.display = "none"} /></div>}
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 80, background: `linear-gradient(to bottom, ${C.bg}, transparent)` }} />
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 120, background: `linear-gradient(to top, ${C.bg}, transparent)` }} />
          <div style={{ position: "relative", zIndex: 2, padding: "40px 20px 32px" }}>
            <div style={{ width: 72, height: 72, borderRadius: "50%", background: partyColor + "33", color: partyColor, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 24, border: `2px solid ${partyColor}66`, marginBottom: 14, overflow: "hidden" }}>
              {photoUrl ? <img src={photoUrl} alt={name} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} onError={e => { e.target.style.display = "none"; }} /> : initials}
            </div>
            <h1 style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: "clamp(28px, 6vw, 44px)", color: C.parchment, lineHeight: 1.05, marginBottom: 8 }}>{name}</h1>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 12, letterSpacing: "0.1em", padding: "3px 10px", borderRadius: 2, background: partyColor + "22", color: partyColor, border: `1px solid ${partyColor}44` }}>{partyLabel.toUpperCase()}</div>
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim }}>{state} · {chamber}</div>
              {formerMemberLabel(politician) ? (
                <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchment }}>{formerMemberLabel(politician)}</div>
              ) : null}
            </div>
          </div>
        </div>

        {/* YOUR REP BANNER */}
        {profile?.my_reps?.includes(bioguide_id) && (
          <div style={{
            background:    "rgba(201,168,76,0.12)",
            borderBottom:  "1px solid rgba(201,168,76,0.3)",
            padding:       "8px 24px",
            textAlign:     "center",
            fontFamily:    "var(--tl-sans)",
            fontSize:      13,
            color:         "#c9a84c",
            display:       "flex",
            alignItems:    "center",
            justifyContent:"center",
            gap:            6,
          }}>
            <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="#c9a84c" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z"/><circle cx="12" cy="10" r="3"/></svg>
            This politician represents you
          </div>
        )}

        {/* FOLLOWER ROW */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", borderBottom: `1px solid ${C.goldBorderDim}`, gap: 12 }}>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim }}>
            {formatCoverage(latestDonation) ? `Donation matches through ${formatCoverage(latestDonation)}` : "Not enough donation data yet"}
          </div>
          {isSticky ? null : followButton}
        </div>

        <div style={{ padding: "16px 20px 0", maxWidth: 640 }}>
          <GroundlineCta />
        </div>

        <div style={{ padding: "16px 20px 0" }}>
          <AlignmentScores politician={politician} />
        </div>
        {moneySplit ? <MemberMoneySplit split={moneySplit} /> : null}

        {/* STAT CARDS */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, padding: "16px 20px" }}>
          <div style={{ background: C.bgCard, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2, padding: 12, textAlign: "center", cursor: matchPct !== null ? "default" : "pointer" }}
            onClick={() => { if (!userScores) setActiveTab("compare"); }}
          >
            <div style={{ fontFamily: "var(--tl-mono)", fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", color: C.parchmentDim, marginBottom: 6 }}>Your Match</div>
            {matchPct !== null ? (
              <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 22, color: matchPct >= 60 ? C.green : matchPct >= 40 ? C.gold : C.red }}>{matchPct}%</div>
            ) : userScores ? (
              <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 11, color: C.parchmentDim }}>DATA PENDING</div>
            ) : (
              <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 11, color: C.parchmentDim }}>ADD VIEWS</div>
            )}
          </div>
          <div style={{ background: C.bgCard, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2, padding: 12, textAlign: "center" }}>
            <div style={{ fontFamily: "var(--tl-mono)", fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", color: C.parchmentDim, marginBottom: 6 }}>Avg Gift</div>
            {avgDonation != null
              ? <div style={{ fontFamily: "var(--tl-mono)", fontWeight: 600, fontSize: 22, color: avgDonationColor(avgDonation) }}>{formatAmount(avgDonation)}</div>
              : <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13, color: C.parchmentDim }}>— PENDING</div>
            }
          </div>
          <div style={{ background: C.bgCard, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2, padding: 12, textAlign: "center" }}>
            <div style={{ fontFamily: "var(--tl-mono)", fontSize: 9, letterSpacing: "0.1em", textTransform: "uppercase", color: C.parchmentDim, marginBottom: 6 }}>Small-donor alignment</div>
            {politician.small_donor_percentile != null
              ? <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 22, color: "#3ecf8e" }}>{politician.small_donor_percentile}</div>
              : <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13, color: C.parchmentDim }}>Not yet assessed</div>
            }
          </div>
        </div>

        {/* TAB BAR */}
        <div style={{ position: "sticky", top: isSticky ? 57 : 0, zIndex: 100, background: C.bg, borderBottom: `1px solid ${C.goldBorderDim}` }}>
          <div ref={tabBarRef} className="tl-pol-tabs">
            {TABS.map(tab => (
              <button key={tab.id} data-tab={tab.id} onClick={() => setActiveTab(tab.id)}
                style={{ borderBottom: activeTab === tab.id ? `2px solid ${C.gold}` : "2px solid transparent", color: activeTab === tab.id ? C.gold : C.parchmentDim, transition: "color 0.2s" }}
              >{tab.label.toUpperCase()}</button>
            ))}
          </div>
        </div>

        {/* TAB CONTENT */}
        <div style={{ padding: "24px 20px", maxWidth: activeTab === "compare" ? 920 : 640, margin: "0 auto" }}>
          {activeTab === "receipt"     && <TabReceipt     politicianId={politician.id} />}
          {activeTab === "throughline" && <TabThroughline politicianId={politician.id} />}
          {activeTab === "compare"     && <TabCompare     politician={politician} dualTrace={dualTrace} />}
          {activeTab === "voting"      && <TabVoting      politicianId={politician.id} />}
        </div>

      </div>
    </>
  );
}

async function loadDualTrace(politicianId) {
  const empty = { pillarRows: [], statements: [], explanations: [], verifiedNotes: [], preview: false, note: null };
  if (!politicianId) return empty;
  const [scores, statements, explanations, verifiedNotes] = await Promise.all([
    supabase.from("politician_pillar_scores").select("politician_id, pillar, rhetoric_score, rhetoric_count, vote_score, vote_count, gap_score, updated_at").eq("politician_id", politicianId),
    supabase.from("politician_statements").select("id, politician_id, pillar, quote, stance_value, source_type, source_url, published_at").eq("politician_id", politicianId).order("published_at", { ascending: false }),
    supabase.from("vote_explanations").select("id, politician_id, bill_vote_id, bill_title, vote_cast, vote_date, pillar, bill_summary, stated_reason_summary, reason_category, source_url, source_title, published_at").eq("politician_id", politicianId).order("vote_date", { ascending: false }),
    supabase.from("public_verified_notes").select("id, politician_id, target_type, target_pillar, target_ref_id, admin_resolution_note, admin_source_urls, resolution_outcome, resolved_at").eq("politician_id", politicianId).order("resolved_at", { ascending: false }),
  ]);
  return {
    pillarRows: scores.error ? [] : (scores.data || []),
    statements: statements.error ? [] : (statements.data || []),
    explanations: explanations.error ? [] : (explanations.data || []),
    verifiedNotes: verifiedNotes.error ? [] : (verifiedNotes.data || []),
    preview: false,
    note: null,
  };
}

export async function getServerSideProps({ params, query }) {
  const { slug } = params;
  const { data, error } = await supabase.from("politicians").select("*").eq("slug", slug).single();
  if (error || !data) return { props: { politician: null, dualTrace: { pillarRows: [], statements: [], explanations: [], verifiedNotes: [], preview: false, note: null } } };
  const live = await loadDualTrace(data.id);
  const liveEmpty = !(live.pillarRows || []).length && !(live.statements || []).length;
  const usePreview = query?.preview === "dual-trace" || (process.env.NODE_ENV !== "production" && liveEmpty);
  const dualTrace = usePreview ? { ...previewDualTrace(data), verifiedNotes: live.verifiedNotes || [] } : live;
  return { props: { politician: data, dualTrace } };
}
