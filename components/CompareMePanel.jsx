import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { useAuth } from "../lib/auth";
import supabase from "../lib/supabase";
import { PRIMARY, SECONDARY } from "../lib/buttons";
import { DIMENSION_ORDER, poleLabels } from "../lib/thumbprintFraming";
import { DIMENSION_COLORS, DIMENSION_LABELS } from "../lib/l1Questions";
import politicianMatch from "../lib/politicianMatch";
import pillarScores from "../lib/pillarScores";
import compareMeMath from "../lib/compareMeMath";
import {
  SCORES_EVENT,
  mergeDisplayScores,
  persistIssueScore,
  readLocalScores,
} from "../lib/userScoreStore";
import ThumbprintChart from "./ThumbprintChart";
import IssueMicroQuiz from "./IssueMicroQuiz";
import DualTracePanel from "./DualTracePanel";

const { politicianMatchPercent } = politicianMatch;
const { matchingVoteScores } = pillarScores;
const { youPoliticianAlignment, answeredCount } = compareMeMath;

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

const TONE = {
  green: { color: C.green, border: "rgba(76,168,124,0.45)", bg: "rgba(76,168,124,0.12)" },
  amber: { color: C.gold, border: "rgba(201,168,76,0.45)", bg: "rgba(201,168,76,0.12)" },
  red: { color: C.red, border: "rgba(201,76,76,0.45)", bg: "rgba(201,76,76,0.12)" },
  neutral: { color: C.parchmentDim, border: "rgba(168,157,136,0.35)", bg: "rgba(168,157,136,0.08)" },
};

function AlignmentPill({ tone, label }) {
  const style = TONE[tone] || TONE.neutral;
  return (
    <span style={{
      fontFamily: "var(--tl-sans)",
      fontWeight: 700,
      fontSize: 10,
      letterSpacing: "0.06em",
      textTransform: "uppercase",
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

function YouPoliticianBar({ userScore, politicianScore }) {
  return (
    <div style={{ position: "relative", height: 22, background: "rgba(255,255,255,0.12)", borderRadius: 11, overflow: "visible" }}>
      <div style={{
        position: "absolute",
        left: "50%",
        top: 3,
        width: 1,
        height: 16,
        background: "rgba(232,223,200,0.35)",
      }} />
      {politicianScore != null && (
        <div
          title="Politician"
          style={{
            position: "absolute",
            left: `${politicianScore}%`,
            top: 5,
            width: 12,
            height: 12,
            borderRadius: "50%",
            background: C.gold,
            boxShadow: "0 0 0 2px #0d0f14",
            transform: "translateX(-50%)",
          }}
        />
      )}
      {userScore != null && (
        <div
          title="You"
          style={{
            position: "absolute",
            left: `${userScore}%`,
            top: 4,
            width: 14,
            height: 14,
            borderRadius: "50%",
            border: `2px solid ${C.green}`,
            background: "#0d0f14",
            boxSizing: "border-box",
            transform: "translateX(-50%)",
          }}
        />
      )}
    </div>
  );
}

export default function CompareMePanel({ politician, dualTrace }) {
  const router = useRouter();
  const { user, profile, refreshProfile } = useAuth();
  const [localScores, setLocalScores] = useState({});
  const [relative, setRelative] = useState(false);
  const [quizDimension, setQuizDimension] = useState(null);
  const [pickingIssue, setPickingIssue] = useState(false);
  const [chartSize, setChartSize] = useState(230);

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

  useEffect(() => {
    const resize = () => {
      const width = window.innerWidth;
      if (width <= 420) setChartSize(Math.min(280, width - 72));
      else if (width <= 768) setChartSize(220);
      else setChartSize(240);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const userScores = useMemo(
    () => mergeDisplayScores(profile, localScores) || {},
    [profile, localScores]
  );
  const polScores = matchingVoteScores(politician, dualTrace?.pillarRows || []) || {};
  const userAnswered = answeredCount(userScores);
  const hasUserScores = userAnswered > 0;
  const matchPct = hasUserScores ? politicianMatchPercent(userScores, polScores) : null;
  const unanswered = DIMENSION_ORDER.filter((dim) => userScores[dim] == null);

  const openIssue = (dimension) => {
    setPickingIssue(false);
    setQuizDimension(dimension);
  };

  const handleSubmit = async ({ dimension, score, answerIndex }) => {
    const result = await persistIssueScore({
      supabase,
      user,
      refreshProfile,
      dimension,
      score,
      answerIndex,
    });
    setLocalScores(result.state.scores);
    setQuizDimension(null);
  };

  return (
    <div style={{ paddingBottom: 48 }}>
      <div style={{
        fontFamily: "var(--tl-mono)",
        fontWeight: 700,
        fontSize: 11,
        letterSpacing: "0.2em",
        color: C.parchmentDim,
        marginBottom: 12,
        textTransform: "uppercase",
      }}>
        You vs. this politician
      </div>

      <div style={{
        padding: "18px 14px 20px",
        background: C.bgDeep,
        border: `1px solid ${C.goldBorderDim}`,
        borderRadius: 2,
        marginBottom: 24,
      }}>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap", marginBottom: 16 }}>
          <button
            type="button"
            onClick={() => setRelative(false)}
            style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 700,
              fontSize: 11,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              padding: "8px 12px",
              borderRadius: 2,
              cursor: "pointer",
              border: `1px solid ${!relative ? C.gold : C.goldBorder}`,
              background: !relative ? C.gold : "transparent",
              color: !relative ? "#0a0b0d" : C.gold,
            }}
          >
            Thumbprint
          </button>
          <button
            type="button"
            onClick={() => setRelative(true)}
            style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 700,
              fontSize: 11,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              padding: "8px 12px",
              borderRadius: 2,
              cursor: "pointer",
              border: `1px solid ${relative ? C.gold : C.goldBorder}`,
              background: relative ? C.gold : "transparent",
              color: relative ? "#0a0b0d" : C.gold,
            }}
          >
            Relative to the mainstream
          </button>
        </div>
        {relative && (
          <div style={{
            fontFamily: "var(--tl-sans)",
            fontSize: 12,
            color: C.parchmentDim,
            lineHeight: 1.55,
            textAlign: "center",
            marginBottom: 14,
          }}>
            50 is the middle of each scale — the mainstream center of the quiz itself, not a poll of other people.
          </div>
        )}

        <div className="tl-compare-prints" style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
          gap: 16,
          alignItems: "start",
        }}>
          <div style={{ textAlign: "center" }}>
            <div style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 800,
              fontSize: 12,
              letterSpacing: "0.14em",
              color: C.green,
              marginBottom: 8,
            }}>
              YOU
            </div>
            {hasUserScores ? (
              <>
                <div style={{ display: "flex", justifyContent: "center" }}>
                  <ThumbprintChart
                    scores={userScores}
                    size={chartSize}
                    showMainstream={relative}
                    stroke="#4ca87c"
                    fill="rgba(76,168,124,0.12)"
                  />
                </div>
                <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim, marginTop: 6 }}>
                  {userAnswered} of 12 issues answered
                </div>
              </>
            ) : (
              <div style={{
                padding: "18px 14px",
                background: C.bgCard,
                border: `1px solid ${C.goldBorder}`,
                borderRadius: 2,
                textAlign: "left",
              }}>
                <div style={{
                  fontFamily: "var(--tl-sans)",
                  fontWeight: 800,
                  fontSize: 18,
                  color: C.parchment,
                  lineHeight: 1.3,
                  marginBottom: 8,
                }}>
                  Compare how you align with {politician?.name || "this politician"}
                </div>
                <div style={{
                  fontFamily: "var(--tl-sans)",
                  fontSize: 14,
                  color: C.parchmentDim,
                  lineHeight: 1.6,
                  marginBottom: 14,
                }}>
                  The quiz is optional. Answer one issue to start, or take the full 12-question quiz. Their record stays visible either way.
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => setPickingIssue(true)}
                    style={{ ...PRIMARY, fontSize: 12, padding: "12px 14px" }}
                  >
                    PICK ONE ISSUE TO START
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push("/quiz")}
                    style={{ ...SECONDARY, fontSize: 12, padding: "12px 14px" }}
                  >
                    TAKE THE FULL QUIZ
                  </button>
                </div>
              </div>
            )}
          </div>

          <div style={{ textAlign: "center" }}>
            <div style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 800,
              fontSize: 12,
              letterSpacing: "0.14em",
              color: C.gold,
              marginBottom: 8,
            }}>
              POLITICIAN
            </div>
            <div style={{ display: "flex", justifyContent: "center" }}>
              <ThumbprintChart
                scores={polScores}
                size={chartSize}
                showMainstream={relative}
                stroke="#c9a84c"
                fill="rgba(201,168,76,0.10)"
              />
            </div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim, marginTop: 6 }}>
              Voting-record scores across the same 12 issues
            </div>
          </div>
        </div>

        {matchPct != null && (
          <div style={{
            marginTop: 16,
            padding: "12px 14px",
            background: C.bgCard,
            border: `1px solid ${C.goldBorderDim}`,
            textAlign: "center",
          }}>
            <div style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 800,
              fontSize: 28,
              color: matchPct >= 60 ? C.green : matchPct >= 40 ? C.gold : C.red,
            }}>
              {matchPct}% match
            </div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.parchmentDim, marginTop: 4 }}>
              Based on the issues both you and this politician have scored.
            </div>
          </div>
        )}
      </div>

      <div style={{
        fontFamily: "var(--tl-mono)",
        fontWeight: 700,
        fontSize: 11,
        letterSpacing: "0.2em",
        color: C.parchmentDim,
        marginBottom: 12,
        textTransform: "uppercase",
      }}>
        Issue by issue
      </div>

      <div style={{
        padding: "8px 14px 16px",
        background: C.bgDeep,
        border: `1px solid ${C.goldBorderDim}`,
        borderRadius: 2,
        marginBottom: 24,
      }}>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", margin: "8px 0 12px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim }}>
            <span style={{ width: 10, height: 10, borderRadius: "50%", border: `2px solid ${C.green}`, display: "inline-block" }} />
            You
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim }}>
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: C.gold, display: "inline-block" }} />
            Politician
          </span>
        </div>

        {DIMENSION_ORDER.map((dim) => {
          const userScore = userScores[dim] == null ? null : Math.round(userScores[dim]);
          const politicianScore = polScores[dim] == null ? null : Math.round(polScores[dim]);
          const alignment = youPoliticianAlignment(userScore, politicianScore);
          const poles = poleLabels(dim);
          return (
            <div key={dim} style={{ padding: "12px 0", borderBottom: `1px solid ${C.goldBorderDim}` }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center", marginBottom: 8, flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <span style={{ width: 8, height: 8, borderRadius: "50%", background: DIMENSION_COLORS[dim], flexShrink: 0 }} />
                  <span style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 14, color: C.parchment }}>
                    {DIMENSION_LABELS[dim]}
                  </span>
                </div>
                <AlignmentPill tone={alignment.tone} label={alignment.label} />
              </div>
              <YouPoliticianBar userScore={userScore} politicianScore={politicianScore} />
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginTop: 6 }}>
                <span style={{ fontFamily: "var(--tl-sans)", fontSize: 10, color: C.parchmentDim, lineHeight: 1.35, maxWidth: "48%" }}>{poles.low}</span>
                <span style={{ fontFamily: "var(--tl-sans)", fontSize: 10, color: C.parchmentDim, lineHeight: 1.35, maxWidth: "48%", textAlign: "right" }}>{poles.high}</span>
              </div>
              <div style={{
                fontFamily: "var(--tl-sans)",
                fontSize: 12,
                color: C.parchmentDim,
                marginTop: 8,
                lineHeight: 1.5,
              }}>
                {userScore == null && politicianScore == null
                  ? "Not enough data yet"
                  : userScore == null
                    ? `You — · Politician ${politicianScore}`
                    : politicianScore == null
                      ? `You ${userScore} · Politician —`
                      : `You ${userScore} · Politician ${politicianScore} · ${alignment.diff}-pt difference`}
              </div>
              {userScore == null && (
                <button
                  type="button"
                  onClick={() => openIssue(dim)}
                  style={{
                    ...SECONDARY,
                    fontSize: 11,
                    padding: "8px 12px",
                    marginTop: 10,
                  }}
                >
                  ANSWER {DIMENSION_LABELS[dim].toUpperCase()}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <DualTracePanel
        politician={politician}
        pillarRows={dualTrace?.pillarRows || []}
        statements={dualTrace?.statements || []}
        explanations={dualTrace?.explanations || []}
        previewNote={dualTrace?.note || null}
        verifiedNotes={dualTrace?.verifiedNotes || []}
      />

      {pickingIssue && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pick one issue to start"
          onClick={() => setPickingIssue(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 790,
            background: "rgba(0,0,0,0.72)",
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            onClick={(event) => event.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 560,
              maxHeight: "86dvh",
              overflowY: "auto",
              background: "#0a0b0d",
              borderTop: `1px solid ${C.goldBorder}`,
              borderRadius: "12px 12px 0 0",
              padding: "18px 16px calc(84px + env(safe-area-inset-bottom))",
            }}
          >
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 18, color: C.parchment, marginBottom: 6 }}>
              Pick one issue to start
            </div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchmentDim, marginBottom: 14, lineHeight: 1.5 }}>
              One question is enough to place you on that issue. You can answer the rest later.
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {(unanswered.length ? unanswered : DIMENSION_ORDER).map((dim) => (
                <button
                  key={dim}
                  type="button"
                  onClick={() => openIssue(dim)}
                  style={{
                    textAlign: "left",
                    padding: "12px 10px",
                    background: C.bgCard,
                    border: `1px solid ${C.goldBorderDim}`,
                    color: C.parchment,
                    fontFamily: "var(--tl-sans)",
                    fontWeight: 700,
                    fontSize: 13,
                    cursor: "pointer",
                    borderRadius: 2,
                  }}
                >
                  {DIMENSION_LABELS[dim]}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {quizDimension && (
        <IssueMicroQuiz
          dimension={quizDimension}
          onClose={() => setQuizDimension(null)}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  );
}
