import { useEffect, useState } from "react";
import supabase from "../lib/supabase";

const C = {
  bg: "#0a0b0d",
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

const inputStyle = {
  width: "100%",
  background: C.bgDeep,
  color: C.parchment,
  border: `1px solid ${C.goldBorderDim}`,
  borderRadius: 2,
  padding: "10px 12px",
  fontFamily: "var(--tl-sans)",
  fontSize: 14,
  boxSizing: "border-box",
};

export function DisputeThisButton({ onClick, compact = false }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClick?.();
      }}
      style={{
        fontFamily: "var(--tl-sans)",
        fontWeight: 600,
        fontSize: compact ? 11 : 12,
        letterSpacing: "0.04em",
        color: C.parchmentDim,
        background: "transparent",
        border: "none",
        padding: compact ? "2px 0" : "4px 0",
        cursor: "pointer",
        textDecoration: "underline",
        textUnderlineOffset: 3,
        whiteSpace: "nowrap",
      }}
    >
      Dispute this
    </button>
  );
}

export function VerifiedNote({ note }) {
  if (!note?.admin_resolution_note) return null;
  const urls = Array.isArray(note.admin_source_urls) ? note.admin_source_urls : [];
  return (
    <div
      style={{
        marginTop: 8,
        padding: "10px 12px",
        background: "rgba(76,168,124,0.08)",
        border: "1px solid rgba(76,168,124,0.28)",
        borderRadius: 2,
      }}
    >
      <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 11, letterSpacing: "0.12em", color: C.green, marginBottom: 6 }}>
        VERIFIED NOTE
      </div>
      <div style={{ fontFamily: "var(--tl-sans)", fontSize: 14, color: C.parchment, lineHeight: 1.6 }}>
        {note.admin_resolution_note}
      </div>
      {urls.length > 0 && (
        <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
          {urls.map((url) => (
            <a key={url} href={url} target="_blank" rel="noopener noreferrer" style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: C.gold }}>
              {url}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export function notesForTarget(notes, { targetType, targetPillar, targetRefId }) {
  return (notes || []).filter((note) => {
    if (targetRefId) {
      return String(note.target_ref_id || "") === String(targetRefId);
    }
    if (targetType && note.target_type !== targetType) return false;
    if (targetPillar && note.target_pillar !== targetPillar) return false;
    if (!targetPillar && note.target_pillar) return false;
    return !note.target_ref_id;
  });
}

export default function DisputeModal({ open, target, politician, onClose }) {
  const [userNote, setUserNote] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    if (!open) return;
    setUserNote("");
    setSourceUrl("");
    setEmail("");
    setSubmitting(false);
    setError(null);
    setResult(null);
  }, [open, target?.targetLabel, target?.targetRefId, target?.targetType, target?.targetPillar]);

  if (!open || !target) return null;

  const submit = async () => {
    setError(null);
    if (!userNote.trim()) {
      setError("Describe what looks missing or inaccurate.");
      return;
    }
    setSubmitting(true);
    try {
      const headers = { "Content-Type": "application/json" };
      const { data } = await supabase.auth.getSession();
      if (data?.session?.access_token) {
        headers.Authorization = `Bearer ${data.session.access_token}`;
      }
      const response = await fetch("/api/disputes", {
        method: "POST",
        headers,
        body: JSON.stringify({
          politicianId: politician.id,
          politicianSlug: politician.slug,
          targetType: target.targetType,
          targetPillar: target.targetPillar || null,
          targetRefId: target.targetRefId || null,
          targetLabel: target.targetLabel,
          userNote: userNote.trim(),
          suggestedSourceUrl: sourceUrl.trim() || null,
          contactEmail: email.trim() || null,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error || "Could not submit this dispute.");
        setSubmitting(false);
        return;
      }
      setResult(payload);
    } catch {
      setError("Could not submit this dispute.");
    }
    setSubmitting(false);
  };

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 400,
          background: "rgba(0,0,0,0.72)",
        }}
      />
      <div
        role="dialog"
        aria-label="Dispute this record"
        style={{
          position: "fixed",
          zIndex: 401,
          left: "50%",
          top: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(560px, calc(100vw - 24px))",
          maxHeight: "88vh",
          overflowY: "auto",
          background: C.bgCard,
          border: `1px solid ${C.goldBorder}`,
          borderRadius: 2,
          padding: "22px 20px 24px",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 16 }}>
          <div>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 18, color: C.parchment }}>
              Dispute this
            </div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.gold, marginTop: 6, lineHeight: 1.5 }}>
              {target.targetLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: "none", border: "none", color: C.parchmentDim, fontSize: 20, cursor: "pointer", lineHeight: 1 }}
          >
            ×
          </button>
        </div>

        {result ? (
          <div>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 12, letterSpacing: "0.12em", color: C.gold, marginBottom: 10 }}>
              THROUGHLINE CURRENT RECORD
            </div>
            <div
              style={{
                whiteSpace: "pre-wrap",
                fontFamily: "var(--tl-sans)",
                fontSize: 14,
                color: C.parchment,
                lineHeight: 1.65,
                padding: 14,
                background: C.bgDeep,
                border: `1px solid ${C.goldBorderDim}`,
                marginBottom: 14,
              }}
            >
              {result.aiInitialResponse}
            </div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.parchmentDim, lineHeight: 1.6, marginBottom: 16 }}>
              This dispute is queued for admin review.
              {result.disputeCount ? ` ${result.disputeCount} ${result.disputeCount === 1 ? "note is" : "notes are"} on file for this item.` : ""}
            </div>
            <button
              type="button"
              onClick={onClose}
              style={{
                width: "100%",
                fontFamily: "var(--tl-sans)",
                fontWeight: 700,
                fontSize: 13,
                letterSpacing: "0.08em",
                padding: "11px 0",
                background: C.gold,
                color: C.bg,
                border: "none",
                borderRadius: 2,
                cursor: "pointer",
              }}
            >
              CLOSE
            </button>
          </div>
        ) : (
          <>
            <label style={{ display: "block", marginBottom: 14 }}>
              <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.14em", color: C.parchmentDim, marginBottom: 6 }}>
                WHAT LOOKS MISSING OR INACCURATE
              </div>
              <textarea
                value={userNote}
                onChange={(event) => setUserNote(event.target.value)}
                rows={5}
                placeholder="Describe the missing vote, statement, or context."
                style={{ ...inputStyle, resize: "vertical", lineHeight: 1.5 }}
              />
            </label>
            <label style={{ display: "block", marginBottom: 14 }}>
              <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.14em", color: C.parchmentDim, marginBottom: 6 }}>
                SOURCE URL (OPTIONAL)
              </div>
              <input
                type="url"
                value={sourceUrl}
                onChange={(event) => setSourceUrl(event.target.value)}
                placeholder="https://"
                style={inputStyle}
              />
            </label>
            <label style={{ display: "block", marginBottom: 16 }}>
              <div style={{ fontFamily: "var(--tl-mono)", fontSize: 10, letterSpacing: "0.14em", color: C.parchmentDim, marginBottom: 6 }}>
                EMAIL FOR FOLLOW-UP (OPTIONAL)
              </div>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                style={inputStyle}
              />
            </label>
            {error && (
              <div style={{ fontFamily: "var(--tl-sans)", fontSize: 13, color: C.red, marginBottom: 12 }}>
                {error}
              </div>
            )}
            <button
              type="button"
              onClick={submit}
              disabled={submitting}
              style={{
                width: "100%",
                fontFamily: "var(--tl-sans)",
                fontWeight: 700,
                fontSize: 13,
                letterSpacing: "0.08em",
                padding: "11px 0",
                background: submitting ? "rgba(201,168,76,0.55)" : C.gold,
                color: C.bg,
                border: "none",
                borderRadius: 2,
                cursor: submitting ? "default" : "pointer",
              }}
            >
              {submitting ? "CHECKING THE RECORD…" : "SUBMIT DISPUTE"}
            </button>
          </>
        )}
      </div>
    </>
  );
}
