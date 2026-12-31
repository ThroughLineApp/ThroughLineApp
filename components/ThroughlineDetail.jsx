import { useState } from "react";
import { ThroughlineTimeline, DonationLegend } from "./ThroughlineStoryCard";
import { formatAmountFull } from "../lib/feedUtils";
import { donorSubtitle, shareCaption } from "../lib/committeeLabel";
import { titleCaseDonorName } from "../lib/donorDisplay";
import { partyPlaceLabel } from "../lib/partyPlace";
import { officialParty } from "../lib/officialParty";
import { splitVoteTitle } from "../lib/voteTitle";

const C = {
  gold: "#c9a84c",
  teal: "#06b6d4",
  parchment: "#f3ead4",
  dim: "#cbbfa6",
  card: "#12141c",
};

function formatDate(value) {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function shortDate(value) {
  return formatDate(value);
}

function photoUrl(bioguide) {
  if (!bioguide) return null;
  return `https://bioguide.congress.gov/bioguide/photo/${bioguide[0].toUpperCase()}/${bioguide}.jpg`;
}

function Receipt({ href, children }) {
  if (!href) return null;
  return <a href={href} target="_blank" rel="noopener noreferrer" style={{ color: C.gold, fontSize: 13 }}>{children}</a>;
}

function ContributionChart({ bars, color }) {
  const rows = (bars || []).filter((row) => row && row.date);
  const max = Math.max(1, ...rows.map((row) => Number(row.amount) || 0));
  if (!rows.length) {
    return <div style={{ color: C.dim, fontSize: 13, marginTop: 12 }}>No dated contributions are on file for this chart.</div>;
  }
  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ color: C.parchment, fontSize: 13, fontWeight: 700 }}>Dated amounts on file</div>
      <div style={{ display: "flex", justifyContent: "space-between", color: C.dim, fontSize: 11, marginTop: 8 }}>
        <span>$0</span>
        <span>{formatAmountFull(max)}</span>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 8, minHeight: 156, marginTop: 6, borderBottom: "1px solid rgba(255,255,255,0.12)", paddingBottom: 4 }}>
        {rows.slice(-8).map((row) => {
          const amount = Number(row.amount) || 0;
          const height = Math.max(10, Math.round((amount / max) * 84));
          return (
            <div key={row.date} style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ height: 28, color: C.parchment, fontSize: 11, fontWeight: 700, textAlign: "center", lineHeight: "28px", whiteSpace: "nowrap" }}>{formatAmountFull(amount)}</div>
              <div style={{ height: 92, display: "flex", alignItems: "flex-end" }}>
                <div title={`${formatDate(row.date)} ${formatAmountFull(amount)}`} style={{ width: 28, height, background: color, borderRadius: "4px 4px 0 0" }} />
              </div>
              <div style={{ color: C.dim, fontSize: 10, textAlign: "center", marginTop: 4, lineHeight: 1.2 }}>{shortDate(row.date)}</div>
            </div>
          );
        })}
      </div>
      <div style={{ color: C.dim, fontSize: 11, marginTop: 6 }}>Date</div>
    </div>
  );
}

function ShareChart({ share, color, donationKind }) {
  if (share == null || !Number.isFinite(Number(share))) return null;
  const pct = Number(share) * 100;
  const label = pct > 0 && pct < 1 ? "<1%" : `${Math.round(pct)}%`;
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, color: C.parchment, fontSize: 13, fontWeight: 700 }}>
        <span>{shareCaption(donationKind)}</span>
        <span style={{ color }}>{label}</span>
      </div>
      <div style={{ height: 10, borderRadius: 99, background: "rgba(255,255,255,0.08)", overflow: "hidden", marginTop: 6 }}>
        <div style={{ width: `${Math.max(2, Math.min(100, pct))}%`, height: "100%", background: color }} />
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", color: C.dim, fontSize: 11, marginTop: 4 }}>
        <span>0%</span>
        <span>100%</span>
      </div>
    </div>
  );
}

export default function ThroughlineDetail({ story, profile }) {
  const [imgError, setImgError] = useState(false);
  if (!story) return null;
  const donor = story.donors?.[0] || {};
  const profileBars = profile?.contributions?.length ? profile.contributions : [];
  const receiptBar = donor.date ? [{ date: donor.date, amount: donor.amount }] : [];
  const byDate = new Map();
  for (const row of [...profileBars, ...receiptBar]) {
    const date = String(row?.date || "").slice(0, 10);
    const amount = Number(row?.amount) || 0;
    if (!date || amount <= 0) continue;
    const prior = byDate.get(date);
    if (prior == null) byDate.set(date, amount);
    else if (prior !== amount) byDate.set(date, Math.max(prior, amount));
  }
  const bars = [...byDate.entries()]
    .map(([date, amount]) => ({ date, amount }))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const titles = splitVoteTitle({
    rawName: story.voteQuestion || story.bill_name || story.billName,
    enriched: story.bill_name_enriched,
    billTitle: story.officialTitle || story.billTitle || story.billName,
    billId: story.bill_id,
    shortTitle: story.shortTitle || story.short_title,
  });
  const connected = donor.connectedOrganization;
  const photo = photoUrl(story.bioguideId);
  const ring = donor.donationKind === "super_pac" ? "#8b5cf6" : "#06b6d4";

  if (story.kind === "contrast") {
    const committees = story.committees || story.donors || [];
    const max = Math.max(1, ...committees.map((row) => Number(row.amount) || 0));
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <section style={{ background: "linear-gradient(165deg, #1a1e2a 0%, #101218 100%)", borderRadius: 16, padding: 16, border: "1px solid rgba(201,168,76,0.28)" }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
            {photo && !imgError ? (
              <img src={photo} alt="" onError={() => setImgError(true)} style={{ width: 68, height: 68, borderRadius: "50%", objectFit: "cover", border: `4px solid ${C.gold}` }} />
            ) : (
              <div style={{ width: 68, height: 68, borderRadius: "50%", background: "#1c2030", color: C.parchment, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, border: `4px solid ${C.gold}` }}>
                {(story.politicianName || "?").charAt(0)}
              </div>
            )}
            <div>
              <div style={{ color: C.parchment, fontWeight: 800, fontSize: 22 }}>{story.politicianName}</div>
              <div style={{ color: C.dim, fontSize: 13, marginTop: 4 }}>{partyPlaceLabel(officialParty(story.bioguideId, story.party), story.state)}</div>
              <div style={{ color: C.dim, fontSize: 13, marginTop: 4 }}>PAC receipts on file</div>
            </div>
          </div>
          <p style={{ color: C.parchment, fontSize: 15, lineHeight: 1.5, margin: 0 }}>{story.contrastText}</p>
          <div style={{ color: C.gold, fontSize: 28, fontWeight: 800, marginTop: 12 }}>{formatAmountFull(story.pacTotal)}</div>
          <div style={{ color: C.dim, fontSize: 13 }}>{story.pacCount} committees</div>
        </section>
        <section style={{ background: C.card, borderRadius: 16, padding: 16 }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: "0.12em" }}>BY COMMITTEE</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
            {committees.map((row) => (
              <div key={row.pacId || row.name}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, color: C.parchment, fontSize: 13 }}>
                  <span title={titleCaseDonorName(row.name)}>{titleCaseDonorName(row.name)}</span>
                  <span>{formatAmountFull(row.amount)}</span>
                </div>
                <div style={{ height: 8, borderRadius: 99, background: "rgba(255,255,255,0.08)", marginTop: 4 }}>
                  <div style={{ width: `${Math.max(2, Math.round(((Number(row.amount) || 0) / max) * 100))}%`, height: "100%", background: C.teal, borderRadius: 99 }} />
                </div>
                <Receipt href={row.fecUrl}>FEC record</Receipt>
              </div>
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section style={{ background: "linear-gradient(165deg, #1a1e2a 0%, #101218 100%)", borderRadius: 16, padding: 16, border: "1px solid rgba(201,168,76,0.28)" }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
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
                border: `4px solid ${ring}`,
                boxShadow: `0 0 0 3px #0b0d12, 0 0 16px ${ring}88`,
              }}
            />
          ) : (
            <div style={{
              width: 68, height: 68, borderRadius: "50%", background: "#1c2030", color: C.parchment,
              display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800,
              border: `4px solid ${ring}`,
            }}>
              {(story.politicianName || "?").charAt(0)}
            </div>
          )}
          <div style={{ color: C.parchment, fontWeight: 800, fontSize: 22 }}>{story.politicianName}</div>
        </div>
        <ThroughlineTimeline story={story} />
        <div style={{ marginTop: 12 }}><DonationLegend /></div>
      </section>

      <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 12 }}>
        <div style={{ background: C.card, borderRadius: 16, padding: 16 }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: "0.12em" }}>DONOR</div>
          <h2 style={{ color: C.parchment, fontSize: 20, margin: "8px 0" }}>
            {donor.pacId ? <a href={`/pac/${donor.pacId}`} style={{ color: C.parchment }}>{titleCaseDonorName(donor.name)}</a> : titleCaseDonorName(donor.name)}
          </h2>
          <div style={{ color: C.dim, fontSize: 13 }}>{donorSubtitle(donor)}</div>
          <p style={{ color: C.parchment, fontSize: 14, lineHeight: 1.5 }}>{donor.whoTheyAre || "No committee profile is on file yet."}</p>
          {connected ? (
            <div style={{ color: C.dim, fontSize: 12 }}>Connected organization: {connected}</div>
          ) : null}
          <div style={{ color: C.parchment, fontSize: 14, marginTop: 8 }}>Committee total on file for this member: {formatAmountFull(profile?.total ?? donor.amount)}</div>
          <ContributionChart bars={bars} color={C.teal} />
          <ShareChart share={profile?.share ?? story.donorShare} color={C.teal} donationKind={donor.donationKind} />
        </div>
        <div style={{ background: C.card, borderRadius: 16, padding: 16 }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: "0.12em" }}>BILL</div>
          <h2 style={{ color: C.parchment, fontSize: 20, margin: "8px 0" }}>{titles.shortTitle}</h2>
          {(story.proceduralStep || titles.proceduralStep) ? (
            <div style={{ color: C.dim, fontSize: 13 }}>{story.proceduralStep || titles.proceduralStep}</div>
          ) : null}
          {titles.officialTitle && titles.officialTitle !== titles.shortTitle ? (
            <div style={{ color: C.dim, fontSize: 12, marginTop: 4 }}>{titles.officialTitle}</div>
          ) : null}
          <div style={{ color: C.dim, fontSize: 13, marginTop: 4 }}>{formatDate(story.voteDate)} · {story.howVoted || "Vote not recorded"}</div>
          <p style={{ color: C.parchment, fontSize: 14, lineHeight: 1.5 }}>{story.billSummary || (story.policyArea ? `${story.policyArea}.` : "Open the bill link for the full text.")}</p>
          <Receipt href={story.billUrl}>Congress.gov</Receipt>
        </div>
      </section>

      <section style={{ background: C.card, borderRadius: 16, padding: 16 }}>
        <p style={{ color: C.parchment, fontSize: 14, lineHeight: 1.55, margin: 0 }}>
          {story.politicianName} is listed with {formatAmountFull(donor.amount)} from {titleCaseDonorName(donor.name)} dated {formatDate(donor.date)}, and a {story.howVoted || "recorded"} vote on {formatDate(story.voteDate)}. This shows a match between votes and donors&apos; interests, not proof donations caused the votes.
        </p>
      </section>

      {story.statement?.quote ? (
        <section style={{ background: C.card, borderRadius: 16, padding: 16, borderLeft: `3px solid ${C.gold}` }}>
          <div style={{ color: C.gold, fontSize: 11, letterSpacing: "0.12em" }}>MEMBER RESPONSE</div>
          <p style={{ color: C.parchment, fontSize: 14, lineHeight: 1.5 }}>{story.statement.quote}</p>
          <Receipt href={story.statement.sourceUrl}>Statement source</Receipt>
        </section>
      ) : null}

      <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
        <Receipt href={donor.fecUrl}>FEC record</Receipt>
        <Receipt href={story.voteUrl}>Roll call</Receipt>
        <Receipt href={story.billUrl}>Congress.gov</Receipt>
      </div>
    </div>
  );
}
