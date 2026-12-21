import { useMemo, useState } from "react";
import { DIMENSION_ORDER, poleLabels } from "../lib/thumbprintFraming";
import pillarScores from "../lib/pillarScores";
import compareMeMath from "../lib/compareMeMath";
import DisputeModal, { DisputeThisButton, VerifiedNote, notesForTarget } from "./DisputeThis";

const { resolvePillarRecord } = pillarScores;
const {
  wordsVotesMatch,
  wordsVotesTone,
  missingRecordReason,
  overallWordsVotesScore,
  sortWordsVotesRows,
} = compareMeMath;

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
  gray: "#8a8478",
};

const TONE = {
  green: { color: C.green, border: "rgba(76,168,124,0.45)", bg: "rgba(76,168,124,0.12)", span: "rgba(76,168,124,0.55)" },
  amber: { color: C.gold, border: "rgba(201,168,76,0.45)", bg: "rgba(201,168,76,0.12)", span: "rgba(201,168,76,0.55)" },
  red: { color: C.red, border: "rgba(201,76,76,0.45)", bg: "rgba(201,76,76,0.12)", span: "rgba(201,76,76,0.55)" },
  gray: { color: C.gray, border: "rgba(138,132,120,0.4)", bg: "rgba(138,132,120,0.1)", span: "rgba(138,132,120,0.35)" },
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

function WordsVotesBar({ rhetoric, vote, tone, limitedVote, limitedRhetoric, onClick }) {
  const left = rhetoric != null && vote != null ? Math.min(rhetoric, vote) : null;
  const width = rhetoric != null && vote != null ? Math.abs(rhetoric - vote) : 0;
  const span = (TONE[tone] || TONE.gray).span;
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
      <div style={{ position: "relative", height: 18, background: "rgba(255,255,255,0.12)", borderRadius: 9 }}>
        {left != null && width > 0 && (
          <div
            style={{
              position: "absolute",
              left: `${left}%`,
              width: `${width}%`,
              top: 6,
              height: 6,
              background: span,
              borderRadius: 3,
            }}
          />
        )}
        {!limitedRhetoric && rhetoric != null && (
          <div
            title="Public statements"
            style={{
              position: "absolute",
              left: `${rhetoric}%`,
              top: 2,
              width: 14,
              height: 14,
              borderRadius: "50%",
              border: "2px solid #e8dfc8",
              background: "transparent",
              boxSizing: "border-box",
              transform: "translateX(-50%)",
            }}
          />
        )}
        {!limitedVote && vote != null && (
          <div
            title="Votes"
            style={{
              position: "absolute",
              left: `${vote}%`,
              top: 3,
              width: 12,
              height: 12,
              borderRadius: "50%",
              background: C.gold,
              transform: "translateX(-50%)",
            }}
          />
        )}
      </div>
    </button>
  );
}

function TonePill({ tone, label }) {
  const style = TONE[tone] || TONE.gray;
  return (
    <span style={{
      fontFamily: "var(--tl-sans)",
      fontWeight: 700,
      fontSize: 10,
      letterSpacing: "0.04em",
      color: style.color,
      border: `1px solid ${style.border}`,
      background: style.bg,
      borderRadius: 999,
      padding: "3px 8px",
      whiteSpace: "nowrap",
    }}>
      {label}
    </span>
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
  const [sortMode, setSortMode] = useState("gap");
  const [openPillar, setOpenPillar] = useState(null);
  const [disputeTarget, setDisputeTarget] = useState(null);
  const resolved = useMemo(
    () => resolvePillarRecord(politician, pillarRows),
    [politician, pillarRows]
  );

  const rows = DIMENSION_ORDER.map((pillar) => resolved.pillars[pillar]);
  const sorted = sortWordsVotesRows(rows, sortMode);
  const overall = overallWordsVotesScore(resolved.pillars);
  const overallTone = wordsVotesTone(overall);

  return (
    <div style={{ marginBottom: 32, padding: "20px 16px", background: C.bgDeep, border: `1px solid ${C.goldBorderDim}`, borderRadius: 2 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", marginBottom: 6, flexWrap: "wrap" }}>
        <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 18, color: C.parchment, flex: "1 1 220px" }}>
          Words vs. Votes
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
        Each issue compares public statements with the voting record. Open any issue to read the quotes, the votes, and the explanation on record.
      </div>
      {previewNote && (
        <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.gold, marginBottom: 12, lineHeight: 1.5 }}>
          {previewNote}
        </div>
      )}

      <div style={{
        padding: "14px 12px",
        background: C.bgCard,
        border: `1px solid ${C.goldBorderDim}`,
        marginBottom: 16,
        textAlign: "center",
      }}>
        <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.16em", color: C.parchmentDim, marginBottom: 6 }}>
          WORDS VS. VOTES
        </div>
        {overall == null ? (
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 20, color: C.parchmentDim }}>
            Not enough data yet
          </div>
        ) : (
          <>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 36, color: (TONE[overallTone.tone] || TONE.gray).color, lineHeight: 1 }}>
              {overall}
            </div>
            <div style={{ marginTop: 8 }}>
              <TonePill tone={overallTone.tone} label={overallTone.label} />
            </div>
          </>
        )}
      </div>

      <div style={{ display: "flex", gap: 16, justifyContent: "center", flexWrap: "wrap", marginBottom: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim }}>
          <div style={{ width: 12, height: 12, borderRadius: "50%", border: "2px solid #e8dfc8", boxSizing: "border-box" }} /> Public statements
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim }}>
          <div style={{ width: 10, height: 10, borderRadius: "50%", background: C.gold }} /> Votes
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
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
      </div>

      {sorted.map((row) => {
        const poles = poleLabels(row.pillar);
        const match = wordsVotesMatch(row.gap_score);
        const tone = wordsVotesTone(match);
        const missing = match == null;
        return (
          <div key={row.pillar} style={{ padding: "12px 0", borderBottom: `1px solid ${C.goldBorderDim}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button
                type="button"
                onClick={() => setOpenPillar(row.pillar)}
                style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13, color: C.parchment, textAlign: "left" }}
              >
                {DIMENSION_LABELS[row.pillar]}
                {!missing && (
                  <span style={{ marginLeft: 8, color: (TONE[tone.tone] || TONE.gray).color }}>
                    {match}
                  </span>
                )}
              </button>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <TonePill tone={tone.tone} label={missing ? "Not enough data" : tone.label} />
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
            {missing ? (
              <button
                type="button"
                onClick={() => setOpenPillar(row.pillar)}
                style={{
                  display: "block",
                  width: "100%",
                  textAlign: "left",
                  background: "transparent",
                  border: "none",
                  padding: 0,
                  cursor: "pointer",
                  fontFamily: "var(--tl-sans)",
                  fontSize: 12,
                  color: C.parchmentDim,
                  lineHeight: 1.5,
                }}
              >
                {missingRecordReason(row)}
              </button>
            ) : (
              <>
                <WordsVotesBar
                  rhetoric={row.rhetoric_score}
                  vote={row.vote_score}
                  tone={tone.tone}
                  limitedVote={row.voteLimited}
                  limitedRhetoric={row.rhetoricLimited}
                  onClick={() => setOpenPillar(row.pillar)}
                />
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4, gap: 8 }}>
                  <span style={{ fontFamily: "var(--tl-sans)", fontSize: 10, color: C.parchmentDim }}>{poles.low}</span>
                  <span style={{ fontFamily: "var(--tl-sans)", fontSize: 10, color: C.parchmentDim, textAlign: "right" }}>{poles.high}</span>
                </div>
              </>
            )}
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim, marginTop: 6 }}>
              {row.rhetoric_count || 0} statement{(row.rhetoric_count || 0) === 1 ? "" : "s"}
              {" · "}
              {row.vote_count || 0} vote{(row.vote_count || 0) === 1 ? "" : "s"}
              {!missing && row.gap_score != null ? ` · ${Math.round(row.gap_score)}-pt gap` : ""}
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

