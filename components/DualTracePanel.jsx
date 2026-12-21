import { useMemo, useState } from "react";
import { DIMENSION_ORDER, poleLabels } from "../lib/thumbprintFraming";
import pillarScores from "../lib/pillarScores";
import DisputeModal, { DisputeThisButton, VerifiedNote, notesForTarget } from "./DisputeThis";

const { LIMITED_RECORD, resolvePillarRecord } = pillarScores;

const C = {
  bgCard: "#11131a",
  bgDeep: "#0d0f14",
  gold: "#c9a84c",
  goldBorder: "rgba(201,168,76,0.35)",
  goldBorderDim: "rgba(201,168,76,0.12)",
  parchment: "#e8dfc8",
  parchmentDim: "#a89d88",
  green: "#4ca87c",
  red: "#c94c4c",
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

const DIMENSION_COLORS = {
  economic: "#c9a84c", healthcare: "#c94c78", climate: "#4ca87c",
  criminal: "#c97c4c", immigration: "#4c78c9", foreign: "#8e4cc9",
  education: "#c98e4c", freedom: "#4cc9c9", guns: "#c94c4c",
  housing: "#78c94c", tech: "#4c8ec9", voting: "#c94c9e",
};

function formatDate(dateStr) {
  if (!dateStr) return "Date not listed";
  const d = new Date(dateStr.length === 10 ? `${dateStr}T12:00:00Z` : dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

function DualTraceRadar({ rhetoricScores, voteScores, size = 260 }) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.36;
  const dims = DIMENSION_ORDER;

  const pointsFor = (scores) => {
    const pts = [];
    dims.forEach((dim, i) => {
      const score = scores?.[dim];
      if (score == null || Number.isNaN(Number(score))) return;
      const angle = (Math.PI * 2 * i) / dims.length - Math.PI / 2;
      const rad = (Number(score) / 100) * r;
      pts.push([cx + rad * Math.cos(angle), cy + rad * Math.sin(angle)]);
    });
    return pts;
  };

  const rhetoricPts = pointsFor(rhetoricScores);
  const votePts = pointsFor(voteScores);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="What they ran on compared with how they voted">
      {[0.25, 0.5, 0.75, 1.0].map((ring) => {
        const rp = dims.map((_, i) => {
          const a = (Math.PI * 2 * i) / dims.length - Math.PI / 2;
          return [cx + ring * r * Math.cos(a), cy + ring * r * Math.sin(a)];
        });
        return <polygon key={ring} points={rp.map((p) => p.join(",")).join(" ")} fill="none" stroke="rgba(201,168,76,0.07)" strokeWidth="1" />;
      })}
      {dims.map((_, i) => {
        const a = (Math.PI * 2 * i) / dims.length - Math.PI / 2;
        return <line key={i} x1={cx} y1={cy} x2={cx + r * Math.cos(a)} y2={cy + r * Math.sin(a)} stroke="rgba(201,168,76,0.08)" strokeWidth="1" />;
      })}
      {votePts.length >= 3 && (
        <polygon
          points={votePts.map((p) => p.join(",")).join(" ")}
          fill="rgba(201,168,76,0.16)"
          stroke="#c9a84c"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {rhetoricPts.length >= 3 && (
        <polygon
          points={rhetoricPts.map((p) => p.join(",")).join(" ")}
          fill="none"
          stroke="#e8dfc8"
          strokeWidth="1.75"
          strokeDasharray="5 4"
          strokeLinejoin="round"
        />
      )}
      {dims.map((dim, i) => {
        const a = (Math.PI * 2 * i) / dims.length - Math.PI / 2;
        const lr = r + 18;
        return (
          <text
            key={dim}
            x={cx + lr * Math.cos(a)}
            y={cy + lr * Math.sin(a)}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="8"
            fontFamily="var(--tl-sans)"
            fontWeight="700"
            fill={DIMENSION_COLORS[dim]}
            opacity={0.8}
          >
            {dim.slice(0, 3).toUpperCase()}
          </text>
        );
      })}
    </svg>
  );
}

function SpectrumBar({ rhetoric, vote, limitedVote, limitedRhetoric, onClick }) {
  const left = rhetoric != null && vote != null ? Math.min(rhetoric, vote) : null;
  const width = rhetoric != null && vote != null ? Math.abs(rhetoric - vote) : 0;
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "block",
        width: "100%",
        background: "transparent",
        border: "none",
        padding: 0,
        cursor: "pointer",
        textAlign: "left",
      }}
    >
      <div style={{ position: "relative", height: 18, background: "rgba(255,255,255,0.05)", borderRadius: 9 }}>
        {left != null && width > 0 && (
          <div
            style={{
              position: "absolute",
              left: `${left}%`,
              width: `${width}%`,
              top: 6,
              height: 6,
              background: "rgba(201,168,76,0.35)",
              borderRadius: 3,
            }}
          />
        )}
        {!limitedRhetoric && rhetoric != null && (
          <div
            title="What they ran on"
            style={{
              position: "absolute",
              left: `calc(${rhetoric}% - 7px)`,
              top: 2,
              width: 14,
              height: 14,
              borderRadius: "50%",
              border: "2px solid #e8dfc8",
              background: "transparent",
              boxSizing: "border-box",
            }}
          />
        )}
        {!limitedVote && vote != null && (
          <div
            title="How they voted"
            style={{
              position: "absolute",
              left: `calc(${vote}% - 6px)`,
              top: 3,
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: C.gold,
            }}
          />
        )}
      </div>
    </button>
  );
}

function itemLabel(politician, pillar, suffix) {
  const name = politician?.name || "This member";
  const issue = DIMENSION_LABELS[pillar];
  return [name, issue, suffix].filter(Boolean).join(" · ");
}

function DrillDown({ politician, pillar, record, statements, explanations, verifiedNotes, onDispute, onClose }) {
  const poles = poleLabels(pillar);
  const quotes = (statements || []).filter((row) => row.pillar === pillar);
  const votes = (explanations || []).filter((row) => row.pillar === pillar);
  const pillarNotes = [
    ...notesForTarget(verifiedNotes, { targetType: "pillar_score", targetPillar: pillar }),
    ...notesForTarget(verifiedNotes, { targetType: "gap", targetPillar: pillar }),
    ...notesForTarget(verifiedNotes, { targetType: "vote_record", targetPillar: pillar }),
  ];
  return (
    <div
      role="dialog"
      aria-label={`${DIMENSION_LABELS[pillar]} detail`}
      style={{
        marginTop: 16,
        padding: 16,
        background: C.bgDeep,
        border: `1px solid ${C.goldBorder}`,
        borderRadius: 2,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
        <div>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 18, color: C.parchment }}>
            {DIMENSION_LABELS[pillar]}
          </div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim, marginTop: 4 }}>
            {poles.low} ← → {poles.high}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <DisputeThisButton
            onClick={() => onDispute({
              targetType: record.voteLimited || record.rhetoricLimited ? "gap" : "pillar_score",
              targetPillar: pillar,
              targetLabel: itemLabel(politician, pillar, record.voteLimited || record.rhetoricLimited ? "Limited record" : "Pillar score"),
            })}
          />
          <button
            type="button"
            onClick={onClose}
            style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 700,
              fontSize: 12,
              color: C.gold,
              background: "transparent",
              border: `1px solid ${C.goldBorder}`,
              borderRadius: 2,
              padding: "6px 10px",
              cursor: "pointer",
              height: 32,
            }}
          >
            CLOSE
          </button>
        </div>
      </div>
      {pillarNotes.map((note) => <VerifiedNote key={note.id} note={note} />)}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8, marginBottom: 16 }}>
        <div style={{ padding: 10, background: C.bgCard, border: `1px solid ${C.goldBorderDim}` }}>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 10, letterSpacing: "0.12em", color: C.parchmentDim }}>WHAT THEY RAN ON</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 20, color: C.parchment, marginTop: 4 }}>
            {record.rhetoricDisplay}
          </div>
        </div>
        <div style={{ padding: 10, background: C.bgCard, border: `1px solid ${C.goldBorderDim}` }}>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 10, letterSpacing: "0.12em", color: C.parchmentDim }}>HOW THEY VOTED</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 20, color: C.gold, marginTop: 4 }}>
            {record.voteDisplay}
          </div>
        </div>
      </div>

      <section style={{ marginBottom: 16 }}>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 13, letterSpacing: "0.12em", color: C.gold, marginBottom: 8 }}>
          WHAT THEY SAID
        </div>
        {quotes.length === 0 ? (
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchmentDim, lineHeight: 1.6 }}>
            No public statement is on file for this issue yet.
          </div>
        ) : quotes.map((row) => (
          <blockquote key={row.id || row.quote} style={{ margin: "0 0 12px", padding: "10px 12px", borderLeft: `2px solid ${C.gold}`, background: C.bgCard }}>
            <div style={{ fontFamily: "var(--tl-sans)", fontStyle: "italic", fontSize: 15, color: C.parchment, lineHeight: 1.6 }}>
              “{row.quote}”
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", marginTop: 8 }}>
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim }}>
                {formatDate(row.published_at)}
                {row.source_url ? (
                  <>
                    {" · "}
                    <a href={row.source_url} target="_blank" rel="noopener noreferrer" style={{ color: C.gold }}>
                      Source
                    </a>
                  </>
                ) : null}
              </div>
              <DisputeThisButton
                compact
                onClick={() => onDispute({
                  targetType: "statement",
                  targetPillar: pillar,
                  targetRefId: row.id,
                  targetLabel: itemLabel(politician, pillar, "Statement"),
                })}
              />
            </div>
            {notesForTarget(verifiedNotes, { targetRefId: row.id }).map((note) => (
              <VerifiedNote key={note.id} note={note} />
            ))}
          </blockquote>
        ))}
      </section>

      <section style={{ marginBottom: 16 }}>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 13, letterSpacing: "0.12em", color: C.gold, marginBottom: 8 }}>
          HOW THEY VOTED
        </div>
        {votes.length === 0 ? (
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchmentDim, lineHeight: 1.6 }}>
            No mismatched bill votes are listed for this issue yet.
          </div>
        ) : votes.map((row) => {
          const yea = String(row.vote_cast || "").toLowerCase().startsWith("y");
          return (
            <div key={row.id || `${row.bill_title}-${row.vote_date}`} style={{ padding: "10px 0", borderBottom: `1px solid ${C.goldBorderDim}` }}>
              <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
                <div style={{
                  fontFamily: "var(--tl-sans)",
                  fontWeight: 800,
                  fontSize: 11,
                  letterSpacing: "0.08em",
                  color: yea ? C.green : C.red,
                  border: `1px solid ${yea ? C.green : C.red}`,
                  padding: "2px 8px",
                  borderRadius: 2,
                  flexShrink: 0,
                }}>
                  {yea ? "YEA" : "NAY"}
                </div>
                <div>
                  <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 14, color: C.parchment }}>
                    {row.bill_title || "Recorded vote"}
                  </div>
                  <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim, marginTop: 3 }}>
                    {formatDate(row.vote_date)}
                  </div>
                  {row.bill_summary && (
                    <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchmentDim, lineHeight: 1.55, marginTop: 6 }}>
                      {row.bill_summary}
                    </div>
                  )}
                  <div style={{ marginTop: 8 }}>
                    <DisputeThisButton
                      compact
                      onClick={() => onDispute({
                        targetType: "vote_record",
                        targetPillar: pillar,
                        targetRefId: row.id || row.bill_vote_id,
                        targetLabel: itemLabel(politician, pillar, "Vote record"),
                      })}
                    />
                  </div>
                  {notesForTarget(verifiedNotes, { targetRefId: row.id || row.bill_vote_id }).map((note) => (
                    <VerifiedNote key={note.id} note={note} />
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </section>

      <section>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 13, letterSpacing: "0.12em", color: C.gold, marginBottom: 8 }}>
          THEIR EXPLANATION
        </div>
        {votes.length === 0 ? (
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchmentDim, lineHeight: 1.6 }}>
            No public explanation found
          </div>
        ) : votes.map((row) => {
          const missing = !row.stated_reason_summary || row.reason_category === "no_statement_found";
          return (
            <div key={`why-${row.id || row.bill_title}`} style={{ marginBottom: 12 }}>
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim, marginBottom: 4 }}>
                {row.bill_title || "Recorded vote"}
              </div>
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchment, lineHeight: 1.6 }}>
                {missing ? "No public explanation found" : row.stated_reason_summary}
              </div>
              {!missing && row.source_url && (
                <a href={row.source_url} target="_blank" rel="noopener noreferrer" style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.gold }}>
                  {row.source_title || "Read the source"}
                </a>
              )}
              <div style={{ marginTop: 6 }}>
                <DisputeThisButton
                  compact
                  onClick={() => onDispute({
                    targetType: "vote_explanation",
                    targetPillar: pillar,
                    targetRefId: row.id || row.bill_vote_id,
                    targetLabel: itemLabel(politician, pillar, "Vote explanation"),
                  })}
                />
              </div>
              {notesForTarget(verifiedNotes, { targetRefId: row.id || row.bill_vote_id }).map((note) => (
                <VerifiedNote key={`why-${note.id}`} note={note} />
              ))}
            </div>
          );
        })}
      </section>
    </div>
  );
}

export default function DualTracePanel({ politician, pillarRows, statements, explanations, previewNote, verifiedNotes }) {
  const [sortMode, setSortMode] = useState("all");
  const [openPillar, setOpenPillar] = useState(null);
  const [disputeTarget, setDisputeTarget] = useState(null);
  const resolved = useMemo(
    () => resolvePillarRecord(politician, pillarRows),
    [politician, pillarRows]
  );

  const hasRhetoric = Object.keys(resolved.rhetoricScores).length > 0;
  const hasVotes = Object.keys(resolved.voteScores).length > 0;
  const rows = DIMENSION_ORDER.map((pillar) => resolved.pillars[pillar]);
  const sorted = sortMode === "gap"
    ? [...rows].sort((a, b) => (b.gap_score ?? -1) - (a.gap_score ?? -1))
    : rows;

  return (
    <div style={{ marginBottom: 32, padding: "20px 16px", background: C.bgDeep, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", marginBottom: 6, flexWrap: "wrap" }}>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 18, color: C.parchment, flex: "1 1 220px" }}>
          What they ran on vs. how they voted
        </div>
        <DisputeThisButton
          onClick={() => setDisputeTarget({
            targetType: "radar",
            targetPillar: null,
            targetLabel: `${politician?.name || "This member"} · Dual-trace radar`,
          })}
        />
      </div>
      {notesForTarget(verifiedNotes, { targetType: "radar" }).map((note) => (
        <VerifiedNote key={note.id} note={note} />
      ))}
      <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchmentDim, lineHeight: 1.6, marginBottom: 16 }}>
        The dashed outline is the public record of what they ran on. The solid trace is how they voted. Open any issue to read the quotes, the votes, and the explanation on record.
      </div>
      {previewNote && (
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.gold, marginBottom: 12, lineHeight: 1.5 }}>
          {previewNote}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "center", marginBottom: 8 }}>
        <DualTraceRadar rhetoricScores={resolved.rhetoricScores} voteScores={resolved.voteScores} />
      </div>
      <div style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim }}>
          <div style={{ width: 18, height: 0, borderTop: "2px dashed #e8dfc8" }} /> What they ran on
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim }}>
          <div style={{ width: 18, height: 2, background: C.gold }} /> How they voted
        </div>
      </div>
      {(!hasRhetoric || !hasVotes) && (
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchmentDim, textAlign: "center", marginBottom: 16, lineHeight: 1.5 }}>
          {!hasRhetoric && !hasVotes
            ? "Neither a statement record nor a vote record is complete enough to draw yet."
            : !hasRhetoric
              ? "Only the voting record is drawn. Statement scores appear when public quotes are on file."
              : "Only the statement record is drawn. Vote scores appear when enough recorded votes can be classified."}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() => setSortMode("all")}
          style={{
            fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 11, letterSpacing: "0.08em",
            padding: "6px 12px", borderRadius: 2, cursor: "pointer",
            border: `1px solid ${sortMode === "all" ? C.gold : C.goldBorderDim}`,
            background: sortMode === "all" ? "rgba(201,168,76,0.12)" : "transparent",
            color: sortMode === "all" ? C.gold : C.parchmentDim,
          }}
        >
          ALL 12 ISSUES
        </button>
        <button
          type="button"
          onClick={() => setSortMode("gap")}
          style={{
            fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 11, letterSpacing: "0.08em",
            padding: "6px 12px", borderRadius: 2, cursor: "pointer",
            border: `1px solid ${sortMode === "gap" ? C.gold : C.goldBorderDim}`,
            background: sortMode === "gap" ? "rgba(201,168,76,0.12)" : "transparent",
            color: sortMode === "gap" ? C.gold : C.parchmentDim,
          }}
        >
          LARGEST GAP FIRST
        </button>
      </div>

      {sorted.map((row) => {
        const poles = poleLabels(row.pillar);
        return (
          <div key={row.pillar} style={{ padding: "10px 0", borderBottom: `1px solid ${C.goldBorderDim}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 6 }}>
              <button
                type="button"
                onClick={() => setOpenPillar(row.pillar)}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13, color: C.parchment }}
              >
                {DIMENSION_LABELS[row.pillar]}
              </button>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim }}>
                  {row.gap_score != null ? `Gap ${Math.round(row.gap_score)}` : (row.voteLimited || row.rhetoricLimited ? LIMITED_RECORD : "—")}
                </div>
                <DisputeThisButton
                  compact
                  onClick={() => setDisputeTarget({
                    targetType: row.voteLimited || row.rhetoricLimited ? "gap" : "pillar_score",
                    targetPillar: row.pillar,
                    targetLabel: itemLabel(
                      politician,
                      row.pillar,
                      row.voteLimited || row.rhetoricLimited ? "Limited record" : "Pillar score"
                    ),
                  })}
                />
              </div>
            </div>
            {[
              ...notesForTarget(verifiedNotes, { targetType: "pillar_score", targetPillar: row.pillar }),
              ...notesForTarget(verifiedNotes, { targetType: "gap", targetPillar: row.pillar }),
            ].map((note) => <VerifiedNote key={note.id} note={note} />)}
            <SpectrumBar
              rhetoric={row.rhetoric_score}
              vote={row.vote_score}
              limitedVote={row.voteLimited}
              limitedRhetoric={row.rhetoricLimited}
              onClick={() => setOpenPillar(row.pillar)}
            />
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
              <span style={{ fontFamily: "var(--tl-sans)", fontSize: 10, color: C.parchmentDim }}>{poles.low}</span>
              <span style={{ fontFamily: "var(--tl-sans)", fontSize: 10, color: C.parchmentDim }}>{poles.high}</span>
            </div>
          </div>
        );
      })}

      {openPillar && (
        <DrillDown
          politician={politician}
          pillar={openPillar}
          record={resolved.pillars[openPillar]}
          statements={statements}
          explanations={explanations}
          verifiedNotes={verifiedNotes}
          onDispute={setDisputeTarget}
          onClose={() => setOpenPillar(null)}
        />
      )}

      <DisputeModal
        open={Boolean(disputeTarget)}
        target={disputeTarget}
        politician={politician}
        onClose={() => setDisputeTarget(null)}
      />
    </div>
  );
}
