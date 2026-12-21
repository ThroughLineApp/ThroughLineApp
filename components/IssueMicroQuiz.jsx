import { useEffect, useState } from "react";
import { PRIMARY, SECONDARY } from "../lib/buttons";
import {
  DIMENSION_COLORS,
  DIMENSION_ICONS,
  l1QuestionFor,
  scoreFromL1Answer,
} from "../lib/l1Questions";

const C = {
  bg: "#0a0b0d",
  bgCard: "#11131a",
  gold: "#c9a84c",
  goldBorder: "rgba(201,168,76,0.35)",
  parchment: "#e8dfc8",
  parchmentDim: "#a89d88",
};

export default function IssueMicroQuiz({ dimension, onClose, onSubmit }) {
  const question = l1QuestionFor(dimension);
  const [selected, setSelected] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  if (!question) return null;
  const color = DIMENSION_COLORS[dimension] || C.gold;
  const canSubmit = selected != null && !saving;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    const score = scoreFromL1Answer(question, selected);
    if (score == null) return;
    setSaving(true);
    try {
      await onSubmit?.({ dimension, score, answerIndex: selected });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Answer ${question.label}`}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 800,
        background: "rgba(0,0,0,0.72)",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        padding: 0,
      }}
      onClick={onClose}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 560,
          maxHeight: "92dvh",
          overflowY: "auto",
          background: C.bg,
          borderTop: `1px solid ${C.goldBorder}`,
          borderRadius: "12px 12px 0 0",
          padding: "16px 16px calc(84px + env(safe-area-inset-bottom))",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "3px 10px",
            borderRadius: 20,
            background: `${color}14`,
            border: `1px solid ${color}30`,
          }}>
            <span style={{ fontSize: 13, color }}>{DIMENSION_ICONS[dimension]}</span>
            <span style={{
              fontFamily: "var(--tl-mono)",
              fontWeight: 700,
              fontSize: 10,
              letterSpacing: "0.16em",
              color,
              textTransform: "uppercase",
            }}>
              {question.label}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              fontFamily: "var(--tl-sans)",
              fontSize: 12,
              color: C.parchmentDim,
              background: "none",
              border: "none",
              cursor: "pointer",
              padding: "6px 4px",
            }}
          >
            Close
          </button>
        </div>

        <div style={{
          background: C.bgCard,
          borderLeft: `3px solid ${color}`,
          borderRadius: "0 4px 4px 0",
          padding: "10px 12px",
          marginBottom: 12,
        }}>
          <p style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchmentDim, lineHeight: 1.45, marginBottom: 6 }}>
            {question.scenario}
          </p>
          <p style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 17, color: C.parchment, lineHeight: 1.35 }}>
            {question.question}
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 14 }}>
          {question.answers.map((answer, index) => {
            const active = selected === index;
            return (
              <button
                key={answer.text}
                type="button"
                onClick={() => setSelected(index)}
                style={{
                  width: "100%",
                  textAlign: "left",
                  fontFamily: "var(--tl-sans)",
                  fontWeight: active ? 600 : 400,
                  fontSize: 15,
                  color: active ? C.parchment : C.parchmentDim,
                  background: active ? "rgba(201,168,76,0.1)" : C.bgCard,
                  border: `1.5px solid ${active ? C.gold : "rgba(201,168,76,0.1)"}`,
                  borderRadius: 4,
                  padding: "10px 12px",
                  cursor: "pointer",
                  lineHeight: 1.4,
                }}
              >
                <span style={{
                  fontFamily: "var(--tl-sans)",
                  fontWeight: 700,
                  fontSize: 11,
                  color: active ? C.gold : "rgba(201,168,76,0.35)",
                  marginRight: 10,
                  letterSpacing: "0.06em",
                }}>
                  {String.fromCharCode(65 + index)}
                </span>
                {answer.text}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          style={{
            ...PRIMARY,
            width: "100%",
            fontSize: 14,
            padding: 14,
            opacity: canSubmit ? 1 : 0.4,
            cursor: canSubmit ? "pointer" : "not-allowed",
          }}
        >
          {saving ? "SAVING…" : "SUBMIT ANSWER →"}
        </button>
        <button
          type="button"
          onClick={onClose}
          style={{
            ...SECONDARY,
            width: "100%",
            fontSize: 12,
            padding: 12,
            marginTop: 8,
          }}
        >
          NOT NOW
        </button>
      </div>
    </div>
  );
}
