import { useEffect, useState } from "react";
import { formatAmountFull } from "../lib/feedUtils";
import { circleSize, donorMonogram, donorSubtitle, shareCaption } from "../lib/committeeLabel";
import { titleCaseDonorName } from "../lib/donorDisplay";
import { partyPlaceLabel } from "../lib/partyPlace";
import { officialParty } from "../lib/officialParty";
import { pacLogoUrl } from "../lib/pacLogos";
import { matchedIssueChips, donorInterestAlignment, donorInterestVote } from "../lib/donorBillMatch";
import { splitVoteTitle } from "../lib/voteTitle";
import AlignmentScores from "./AlignmentScores";
import { loadAlignmentScores } from "../lib/loadAlignmentScoresClient";
import scoreFields from "../lib/alignmentScoreFields";

const { hasAlignmentScores, scorePatch } = scoreFields;

const C = {
  card: "#12141c",
  border: "rgba(201,168,76,0.28)",
  gold: "#c9a84c",
  teal: "#06b6d4",
  violet: "#8b5cf6",
  warm: "#e08a3c",
  parchment: "#f3ead4",
  dim: "#cbbfa6",
  good: "#3ecf8e",
  bad: "#f07167",
};

const KIND = {
  individual: { label: "Individual", color: C.gold },
  pac: { label: "PAC", color: C.teal },
  super_pac: { label: "Super PAC", color: C.violet },
  undisclosed: { label: "Undisclosed", color: C.warm },
};

function formatDate(value) {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function gapLabel(donationDate, voteDate) {
  const start = Date.parse(donationDate || "");
  const end = Date.parse(voteDate || "");
  if (!Number.isFinite(start) || !Number.isFinite(end)) return "Gap not recorded";
  const days = Math.round(Math.abs(end - start) / 86400000);
  if (end >= start) return `${days} days later`;
  return `${days} days earlier`;
}

function photoUrl(bioguide) {
  if (!bioguide) return null;
  return `https://bioguide.congress.gov/bioguide/photo/${bioguide[0].toUpperCase()}/${bioguide}.jpg`;
}

function voteAccent(tone, label) {
  if (label === "Voted with donor's interest") return C.bad;
  if (label === "Voted against donor's interest") return C.good;
  if (tone === "with") return C.teal;
  if (tone === "against") return C.warm;
  return C.dim;
}

function quizColor(label) {
  if (label === "Lines up with your answers") return C.good;
  if (label === "Goes against your answers") return C.bad;
  return C.dim;
}

function shareLabel(share) {
  const pct = share * 100;
  if (pct > 0 && pct < 1) return "<1%";
  return `${Math.round(pct)}%`;
}

export function DonationLegend() {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        {Object.entries(KIND).map(([key, item]) => (
          <span key={key} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchment }}>
            <span style={{ width: 9, height: 9, borderRadius: "50%", background: item.color, boxShadow: `0 0 8px ${item.color}` }} />
            {item.label}
          </span>
        ))}
      </div>
      <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchment, lineHeight: 1.5 }}>
        Voted with donor's interest marks a vote that matched the donor. Voted against donor's interest marks a vote that went the other way. Donor interest unclear stays neutral. Lines up with your answers marks a vote that matches the quiz. Goes against your answers marks a vote that does not.
      </div>
    </div>
  );
}

function DonationSplitChart({ amount, share, color }) {
  const total = amount / share;
  const other = Math.max(0, total - amount);
  const max = Math.max(amount, other, 1);
  const rows = [
    ["This gift", amount, color],
    ["Other PAC money", other, "rgba(255,255,255,0.28)"],
  ];
  return (
    <div>
      <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchment, marginBottom: 8 }}>This gift compared with the member's other PAC money</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {rows.map(([label, value, fill]) => (
          <div key={label}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchment, marginBottom: 4 }}>
              <span>{label}</span>
              <span>{formatAmountFull(value)}</span>
            </div>
            <div style={{ height: 10, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
              <div style={{ width: `${Math.max(2, Math.round((value / max) * 100))}%`, height: "100%", background: fill }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DonorMark({ donor, kind, compact }) {
  const size = Math.round(circleSize(donor.amount, { compact }) * 1.15);
  const [logoFailed, setLogoFailed] = useState(false);
  const [wide, setWide] = useState(false);
  const logoUrl = donor.logoUrl || pacLogoUrl(donor.pacId);
  const showLogo = logoUrl && !logoFailed;
  const href = donor.pacId ? `/pac/${donor.pacId}` : null;
  const mark = (
    <div
      aria-hidden="true"
      style={{
        width: showLogo && wide ? Math.round(size * 1.7) : size,
        height: size,
        borderRadius: showLogo ? 10 : "50%",
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        padding: showLogo ? 6 : 0,
        boxSizing: "border-box",
        background: showLogo ? "#ffffff" : `radial-gradient(circle at 32% 28%, #fff6, ${kind.color} 42%, #0b0d12 100%)`,
        border: `2px solid ${kind.color}`,
        boxShadow: `0 0 0 4px ${kind.color}33, 0 0 18px ${kind.color}66`,
        color: "#0b0d12",
        fontFamily: "var(--tl-sans)",
        fontWeight: 800,
        fontSize: size >= 64 ? 16 : 13,
        letterSpacing: "0.04em",
      }}
    >
      {showLogo ? (
        <img
          src={logoUrl}
          alt=""
          onError={() => setLogoFailed(true)}
          onLoad={(event) => setWide(event.currentTarget.naturalWidth > event.currentTarget.naturalHeight * 1.25)}
          style={{ width: "100%", height: "100%", objectFit: "contain" }}
        />
      ) : donorMonogram(donor.name)}
    </div>
  );
  if (!href) return mark;
  return <a href={href} aria-label={`${donor.name || "Committee"} page`} style={{ display: "inline-flex" }}>{mark}</a>;
}

export function ThroughlineTimeline({ story, compact = false }) {
  const donor = story.donors?.[0] || {};
  const kind = KIND[donor.donationKind] || KIND.pac;
  const [reduceMotion, setReduceMotion] = useState(false);
  const titles = splitVoteTitle({
    rawName: story.voteQuestion || story.bill_name || story.billName,
    enriched: story.bill_name_enriched,
    billTitle: story.officialTitle || story.billTitle || story.billName,
    billId: story.bill_id,
    shortTitle: story.shortTitle || story.short_title,
  });
  const shortTitle = story.displayTitle || story.display_title || titles.shortTitle;
  const step = story.proceduralStep || titles.proceduralStep;

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  return (
    <div className="tl-timeline" style={{ display: "grid", gap: 12 }}>
      <style>{`
        .tl-timeline-track { display: grid; grid-template-columns: minmax(0, 1.15fr) 118px minmax(0, 1fr); gap: 10px; align-items: start; }
        .tl-travel { position: absolute; top: 1px; width: 10px; height: 10px; border-radius: 50%; background: ${kind.color}; box-shadow: 0 0 0 4px ${kind.color}33; animation: tlPauseTravel 2.4s ease-in-out infinite; }
        .tl-travel-static { left: calc(100% - 10px); animation: none; }
        @keyframes tlPauseTravel {
          0%, 33% { left: 0; transform: scale(1); }
          83% { left: calc(100% - 10px); transform: scale(1); }
          92% { left: calc(100% - 10px); transform: scale(1.45); }
          100% { left: calc(100% - 10px); transform: scale(1); }
        }
        @media (max-width: 640px) {
          .tl-timeline-track { grid-template-columns: 1fr; }
          .tl-timeline-line { min-height: 72px; }
          .tl-travel { left: 50% !important; margin-left: -5px; animation-name: tlPauseTravelVertical; }
          .tl-travel-static { top: calc(100% - 12px); }
          @keyframes tlPauseTravelVertical {
            0%, 33% { top: 0; transform: scale(1); }
            83% { top: calc(100% - 12px); transform: scale(1); }
            92% { top: calc(100% - 12px); transform: scale(1.45); }
            100% { top: calc(100% - 12px); transform: scale(1); }
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .tl-travel { animation: none; left: calc(100% - 10px); }
        }
      `}</style>
      <div className="tl-timeline-track">
        <div>
          <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.16em", color: kind.color }}>DONATION</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 4 }}>{formatDate(donor.date)}</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: compact ? 20 : 24, color: C.parchment, letterSpacing: "-0.02em", marginTop: 8, overflowWrap: "anywhere" }}>{formatAmountFull(donor.amount)}</div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 8, marginTop: 8, width: "100%" }}>
            <DonorMark donor={donor} kind={kind} compact={compact} />
            <div style={{ width: "100%", minWidth: 0 }}>
              <div
                title={titleCaseDonorName(donor.name) || "Donor not recorded"}
                style={{
                  fontFamily: "var(--tl-sans)",
                  fontSize: compact ? 13 : 15,
                  fontWeight: 700,
                  color: C.parchment,
                  lineHeight: 1.3,
                }}
              >
                {donor.pacId ? (
                  <a
                    href={`/pac/${donor.pacId}`}
                    style={{
                      color: C.parchment,
                      textDecoration: "none",
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >{titleCaseDonorName(donor.name) || "Donor not recorded"}</a>
                ) : (
                  <span
                    style={{
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}
                  >{titleCaseDonorName(donor.name) || "Donor not recorded"}</span>
                )}
              </div>
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 3 }}>{donorSubtitle(donor)}</div>
            </div>
          </div>
        </div>

        <div className="tl-timeline-line" style={{ position: "relative", minHeight: 64, display: "flex", flexDirection: "column", justifyContent: "center" }}>
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
            <span style={{
              fontFamily: "var(--tl-sans)",
              fontSize: 12,
              fontWeight: 800,
              color: "#1a1408",
              background: C.gold,
              borderRadius: 999,
              padding: "4px 10px",
              boxShadow: "0 0 16px rgba(201,168,76,0.35)",
              whiteSpace: "nowrap",
            }}>{gapLabel(donor.date, story.voteDate)}</span>
          </div>
          <div style={{ position: "relative", height: 12 }}>
            <div style={{ position: "absolute", left: 0, right: 8, top: 5, height: 3, borderRadius: 99, background: `linear-gradient(90deg, ${kind.color}, ${C.gold})` }} />
            <div style={{ position: "absolute", right: 0, top: 1, width: 0, height: 0, borderTop: "5px solid transparent", borderBottom: "5px solid transparent", borderLeft: `8px solid ${C.gold}` }} />
            <span className={reduceMotion ? "tl-travel tl-travel-static" : "tl-travel"} />
          </div>
        </div>

        <div>
          <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.16em", color: C.gold }}>VOTE</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 4 }}>{formatDate(story.voteDate)}</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: compact ? 15 : 17, fontWeight: 800, color: C.parchment, lineHeight: 1.3, marginTop: 8, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{shortTitle}</div>
          {step ? (
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 4 }}>{step}</div>
          ) : null}
          {story.howVoted ? (() => {
            const stored = story.donorInterestVote;
            const interest = stored === "with" || stored === "against" || stored === "unknown"
              ? (story.donorInterestSide || donorInterestVote({
                industry: donor.industry,
                bill_id: story.bill_id,
                bill_title: story.officialTitle || story.billTitle,
                short_title: titles.shortTitle,
                vote_question: story.voteQuestion,
              }))
              : (stored || donorInterestVote({
                industry: donor.industry,
                bill_id: story.bill_id,
                bill_title: story.officialTitle || story.billTitle,
                short_title: titles.shortTitle,
                vote_question: story.voteQuestion,
              }));
            const donorVote = stored === "with" || stored === "against" || stored === "unknown"
              ? {
                tone: stored === "with" ? "against" : stored === "against" ? "with" : "neutral",
                label: stored === "with" ? "Voted with donor's interest" : stored === "against" ? "Voted against donor's interest" : "Donor interest unclear",
                voteWord: /^(yea|aye|yes)$/i.test(story.howVoted) ? "Yea" : /^(nay|no)$/i.test(story.howVoted) ? "Nay" : story.howVoted,
              }
              : donorInterestAlignment(story.howVoted, interest);
            const quiz = story.voteAlignment;
            const quizClear = quiz && quiz.tone && quiz.tone !== "neutral";
            return (
              <>
                <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 8 }}>Voted {donorVote.voteWord || story.howVoted}</div>
                <span style={{
                  display: "inline-block", marginTop: 6, padding: "4px 10px", borderRadius: 999,
                  border: `1px solid ${voteAccent(donorVote.tone, donorVote.label)}`,
                  color: voteAccent(donorVote.tone, donorVote.label),
                  fontFamily: "var(--tl-sans)", fontSize: 12, fontWeight: 700,
                }}>{donorVote.tone === "neutral" ? "Donor interest unclear" : donorVote.label}</span>
                {quizClear ? (
                  <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: quizColor(quiz.label), marginTop: 6 }}>{quiz.label}</div>
                ) : quiz?.hint ? (
                  <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.dim, marginTop: 6 }}>{quiz.hint}</div>
                ) : null}
              </>
            );
          })() : null}
        </div>
      </div>
    </div>
  );
}

export default function ThroughlineStoryCard({ story, onFollowDonor, followingDonor, detailHref }) {
  const [imgError, setImgError] = useState(false);
  const [loadedScores, setLoadedScores] = useState(null);
  useEffect(() => {
    if (!story || hasAlignmentScores(story)) return undefined;
    let cancelled = false;
    loadAlignmentScores(story).then((scores) => {
      if (!cancelled) setLoadedScores(scores);
    });
    return () => { cancelled = true; };
  }, [story]);
  if (!story) return null;
  const scoredStory = loadedScores ? { ...story, ...scorePatch(loadedScores) } : story;
  const donor = story.donors?.[0] || {};
  const kind = KIND[donor.donationKind] || KIND.pac;
  const photo = photoUrl(story.bioguideId);
  const share = story.donorShare;
  const href = detailHref || story.detailHref || (story.id ? `/receipt/${story.id}` : null);
  const chips = matchedIssueChips({
    industry: donor.industry || story.industry,
    causeLabel: donor.causeLabel,
    name: donor.name,
    connectedOrganization: donor.connectedOrganization,
  });

  return (
    <article style={{
      background: `linear-gradient(165deg, ${kind.color}22 0%, #171a24 38%, #0e1016 100%)`,
      border: `1px solid ${kind.color}55`,
      borderRadius: 18,
      padding: 16,
      display: "flex",
      flexDirection: "column",
      gap: 14,
      boxShadow: `0 18px 40px rgba(0,0,0,0.34), inset 0 1px 0 ${kind.color}33`,
    }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {photo && !imgError ? (
          <img
            src={photo}
            alt=""
            onError={() => setImgError(true)}
            style={{
              width: 68,
              height: 68,
              borderRadius: "50%",
              objectFit: "cover",
              border: `4px solid ${kind.color}`,
              boxShadow: `0 0 0 3px #0b0d12, 0 0 16px ${kind.color}88`,
            }}
          />
        ) : (
          <div style={{
            width: 68, height: 68, borderRadius: "50%", background: "#1c2030", color: C.parchment,
            display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800,
            border: `4px solid ${kind.color}`,
          }}>
            {(story.politicianName || "?").charAt(0)}
          </div>
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 22, color: C.parchment, letterSpacing: "-0.02em" }}>{story.politicianName}</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 3 }}>
            {partyPlaceLabel(officialParty(story.bioguideId, story.party), story.state)}
          </div>
        </div>
      </div>

      <AlignmentScores politician={scoredStory} compact />

      {story.kind === "contrast" && story.contrastText ? (
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchment, lineHeight: 1.5 }}>{story.contrastText}</div>
      ) : (
        <ThroughlineTimeline story={story} compact />
      )}

      {donor.amount != null && share != null && Number(share) > 0 && Number(share) < 1 ? (
        <DonationSplitChart amount={Number(donor.amount)} share={Number(share)} color={kind.color} />
      ) : null}

      {share != null && Number.isFinite(Number(share)) && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchment, marginBottom: 5 }}>
            <span>{shareCaption(donor.donationKind)}</span>
            <span style={{ fontWeight: 800, color: kind.color }}>{shareLabel(Number(share))}</span>
          </div>
          <div style={{ height: 7, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden" }}>
            <div style={{ width: `${Math.max(2, Math.min(100, Number(share) * 100))}%`, height: "100%", background: kind.color, boxShadow: `0 0 8px ${kind.color}` }} />
          </div>
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {chips.slice(0, 2).map((issue) => (
          <span key={issue} style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.08em", color: C.teal, border: `1px solid ${C.teal}55`, borderRadius: 999, padding: "2px 8px", textTransform: "uppercase" }}>{issue}</span>
        ))}
        {story.alignmentLabel ? (
          <span style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.08em", color: C.gold, border: `1px solid ${C.gold}55`, borderRadius: 999, padding: "2px 8px" }}>{story.alignmentLabel}</span>
        ) : null}
        {story.caresIssue ? (
          <span style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.gold }}>This affects an issue you care about: {story.caresIssue}</span>
        ) : null}
        {onFollowDonor && donor.pacId ? (
          <button type="button" onClick={() => onFollowDonor(donor.pacId)} style={{ marginLeft: "auto", background: "transparent", border: `1px solid ${C.gold}`, color: C.gold, borderRadius: 999, padding: "4px 10px", fontSize: 11 }}>
            {followingDonor?.(donor.pacId) ? "Following" : "Follow PAC"}
          </button>
        ) : null}
      </div>

      {href ? (
        <a href={href} style={{ fontFamily: "var(--tl-sans)", fontSize: 13, fontWeight: 700, color: C.gold, textDecoration: "none" }}>See more</a>
      ) : null}
    </article>
  );
}
