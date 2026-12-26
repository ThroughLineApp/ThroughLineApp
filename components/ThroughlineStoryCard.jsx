import { useEffect, useState } from "react";
import { formatAmountFull } from "../lib/feedUtils";

const C = {
  card: "#12141c",
  border: "rgba(201,168,76,0.22)",
  gold: "#c9a84c",
  teal: "#06b6d4",
  violet: "#8b5cf6",
  warm: "#e08a3c",
  parchment: "#e8dfc8",
  dim: "#a89d88",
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

function circleSize(amount) {
  const value = Math.abs(Number(amount) || 0);
  if (value >= 1000000) return 72;
  if (value >= 100000) return 62;
  if (value >= 10000) return 52;
  return 42;
}

function photoUrl(bioguide) {
  if (!bioguide) return null;
  return `https://bioguide.congress.gov/bioguide/photo/${bioguide[0].toUpperCase()}/${bioguide}.jpg`;
}

function voteAccent(tone) {
  if (tone === "with") return C.teal;
  if (tone === "against") return C.warm;
  return C.gold;
}

export function DonationLegend() {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
      {Object.entries(KIND).map(([key, item]) => (
        <span key={key} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: "var(--tl-sans)", fontSize: 11, color: C.dim }}>
          <span style={{ width: 8, height: 8, borderRadius: "50%", background: item.color }} />
          {item.label}
        </span>
      ))}
    </div>
  );
}

export function ThroughlineTimeline({ story, compact = false }) {
  const donor = story.donors?.[0] || {};
  const kind = KIND[donor.donationKind] || KIND.pac;
  const size = circleSize(donor.amount);
  const [reduceMotion, setReduceMotion] = useState(false);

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
        .tl-timeline-track { display: grid; grid-template-columns: minmax(0, 1fr) minmax(88px, 0.7fr) minmax(0, 1fr); gap: 10px; align-items: center; }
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
          .tl-timeline-line { min-height: 54px; }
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
          <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.14em", color: kind.color }}>DONATION</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 4 }}>{formatDate(donor.date)}</div>
          <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 8 }}>
            <div style={{
              width: size, height: size, borderRadius: "50%", flexShrink: 0,
              background: `${kind.color}22`, border: `2px solid ${kind.color}`,
            }} />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 16, color: C.parchment }}>{formatAmountFull(donor.amount)}</div>
              {donor.logoUrl ? <img src={donor.logoUrl} alt="" style={{ width: 28, height: 28, objectFit: "contain", marginBottom: 4 }} /> : null}
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: compact ? 13 : 14, fontWeight: 700, color: C.parchment, lineHeight: 1.3 }}>{donor.name || "Donor not recorded"}</div>
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 2 }}>
                {donor.causeLabel || donor.connectedOrganization || "No connected organization on file"}
              </div>
            </div>
          </div>
        </div>

        <div className="tl-timeline-line" style={{ position: "relative", height: 46, paddingTop: 16 }}>
          <div style={{ textAlign: "center", fontFamily: "var(--tl-sans)", fontSize: 11, color: C.gold, marginBottom: 6 }}>
            {gapLabel(donor.date, story.voteDate)}
          </div>
          <div style={{ position: "relative", height: 12 }}>
            <div style={{ position: "absolute", left: 0, right: 8, top: 5, height: 2, background: `linear-gradient(90deg, ${kind.color}, ${C.gold})` }} />
            <div style={{ position: "absolute", right: 0, top: 1, width: 0, height: 0, borderTop: "5px solid transparent", borderBottom: "5px solid transparent", borderLeft: `8px solid ${C.gold}` }} />
            <span className={reduceMotion ? "tl-travel tl-travel-static" : "tl-travel"} />
          </div>
        </div>

        <div>
          <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.14em", color: C.gold }}>VOTE</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 4 }}>{formatDate(story.voteDate)}</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: compact ? 13 : 15, fontWeight: 700, color: C.parchment, lineHeight: 1.35, marginTop: 8 }}>{story.billName}</div>
          {story.howVoted ? (
            <span style={{
              display: "inline-block", marginTop: 8, padding: "3px 10px", borderRadius: 999,
              border: `1px solid ${voteAccent(story.voteAlignment?.tone)}`,
              color: voteAccent(story.voteAlignment?.tone),
              fontFamily: "var(--tl-sans)", fontSize: 12, fontWeight: 700,
            }}>{story.voteAlignment?.label || `Voted ${story.howVoted}`}</span>
          ) : null}
          {story.voteAlignment?.hint ? (
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.dim, marginTop: 6 }}>{story.voteAlignment.hint}</div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function ThroughlineStoryCard({ story, onFollowDonor, followingDonor, detailHref }) {
  const [imgError, setImgError] = useState(false);
  if (!story) return null;
  const donor = story.donors?.[0] || {};
  const kind = KIND[donor.donationKind] || KIND.pac;
  const photo = photoUrl(story.bioguideId);
  const share = story.donorShare;
  const href = detailHref || story.detailHref || (story.id ? `/receipt/${story.id}` : null);

  return (
    <article style={{
      background: "linear-gradient(180deg, #171a24 0%, #101218 100%)",
      border: `1px solid ${C.border}`,
      borderRadius: 16,
      padding: 16,
      display: "flex",
      flexDirection: "column",
      gap: 14,
      boxShadow: "0 16px 40px rgba(0,0,0,0.28)",
    }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        {photo && !imgError ? (
          <img src={photo} alt="" onError={() => setImgError(true)} style={{ width: 64, height: 64, borderRadius: "50%", objectFit: "cover", border: `2px solid ${kind.color}` }} />
        ) : (
          <div style={{ width: 64, height: 64, borderRadius: "50%", background: "#1c2030", color: C.parchment, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800 }}>
            {(story.politicianName || "?").charAt(0)}
          </div>
        )}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 20, color: C.parchment }}>{story.politicianName}</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.dim, marginTop: 3 }}>
            {[story.party ? `Party ${story.party}` : null, story.state].filter(Boolean).join(" · ")}
          </div>
        </div>
      </div>

      {story.kind === "contrast" && story.contrastText ? (
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchment, lineHeight: 1.5 }}>{story.contrastText}</div>
      ) : (
        <ThroughlineTimeline story={story} compact />
      )}

      {share != null && (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: "var(--tl-sans)", fontSize: 11, color: C.dim, marginBottom: 4 }}>
            <span>Share of this member&apos;s PAC money</span>
            <span>{Math.round(share * 100)}%</span>
          </div>
          <div style={{ height: 8, borderRadius: 99, background: "rgba(255,255,255,0.06)", overflow: "hidden" }}>
            <div style={{ width: `${Math.max(4, Math.min(100, share * 100))}%`, height: "100%", background: kind.color }} />
          </div>
        </div>
      )}

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {(story.issues || []).slice(0, 2).map((issue) => (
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

      <DonationLegend />

      {href ? (
        <a href={href} style={{ fontFamily: "var(--tl-sans)", fontSize: 13, fontWeight: 700, color: C.gold, textDecoration: "none" }}>See more</a>
      ) : null}
    </article>
  );
}
