import { useEffect, useId, useState } from "react";
import supabase from "../lib/supabase";
import settings from "../lib/monetizationSettings";
import SupportThroughline from "./SupportThroughline";

const C = {
  parchment: "#e8dfc8",
  parchmentDim: "#a89d88",
  gold: "#c9a84c",
  line: "rgba(201,168,76,0.12)",
};

export default function CivicInsightsSettings({
  user,
  profile,
  refreshProfile,
  savePreference,
}) {
  const headingId = useId();
  const labelId = useId();
  const descriptionId = useId();
  const [enabled, setEnabled] = useState(() => settings.readShareAnonymizedInsights(profile));
  const [saving, setSaving] = useState(false);
  const [columnMissing, setColumnMissing] = useState(false);
  const [note, setNote] = useState(null);

  useEffect(() => {
    if (saving || columnMissing) return;
    if (!profile || profile.share_anonymized_insights == null) return;
    setEnabled(profile.share_anonymized_insights === true);
  }, [profile, saving, columnMissing]);

  if (!user?.id) return null;

  async function persist(next) {
    if (typeof savePreference === "function") return savePreference(next);
    const payload = settings.insightsPreferencePayload(next);
    const { data, error } = await supabase
      .from("profiles")
      .update(payload)
      .eq("id", user.id)
      .select("share_anonymized_insights, share_anonymized_insights_updated_at")
      .maybeSingle();
    return { data, error };
  }

  async function onToggle() {
    if (saving || columnMissing) return;
    const next = !enabled;
    const previous = enabled;
    setEnabled(next);
    setNote(null);
    setSaving(true);
    try {
      const { data, error } = await persist(next);
      if (error || !data) {
        setEnabled(previous);
        if (settings.isInsightsColumnMissing(error)) {
          setColumnMissing(true);
          setNote(settings.COLUMN_MISSING);
        } else {
          setNote(settings.SAVE_ERROR);
        }
        return;
      }
      setEnabled(data.share_anonymized_insights === true);
      try {
        await refreshProfile?.();
      } catch {
        console.warn("Profile refresh after insights preference failed.");
      }
    } catch (err) {
      setEnabled(previous);
      if (settings.isInsightsColumnMissing(err)) {
        setColumnMissing(true);
        setNote(settings.COLUMN_MISSING);
      } else {
        setNote(settings.SAVE_ERROR);
      }
    } finally {
      setSaving(false);
    }
  }

  const status = enabled ? settings.STATUS_ON : settings.STATUS_OFF;
  const locked = saving || columnMissing;

  return (
    <section aria-labelledby={headingId} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div>
        <h2
          id={headingId}
          style={{
            fontFamily: "var(--tl-sans)",
            fontWeight: 700,
            fontSize: 10,
            letterSpacing: "0.22em",
            color: C.parchmentDim,
            textTransform: "uppercase",
            margin: "0 0 12px",
          }}
        >
          Settings
        </h2>

        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              id={labelId}
              style={{
                fontFamily: "var(--tl-sans)",
                fontWeight: 600,
                fontSize: 15,
                lineHeight: 1.4,
                color: C.parchment,
              }}
            >
              {settings.INSIGHTS_LABEL}
            </div>
          </div>
          <span
            aria-hidden="true"
            style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 600,
              fontSize: 12,
              letterSpacing: "0.08em",
              color: enabled ? C.gold : C.parchmentDim,
              flexShrink: 0,
            }}
          >
            {status}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-labelledby={labelId}
            aria-describedby={descriptionId}
            aria-busy={saving}
            disabled={locked}
            data-testid="civic-insights-toggle"
            onClick={onToggle}
            style={{
              width: 48,
              height: 44,
              padding: 0,
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              background: "transparent",
              border: "none",
              cursor: locked ? "default" : "pointer",
              flexShrink: 0,
              opacity: columnMissing ? 0.55 : 1,
            }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 44,
                height: 26,
                borderRadius: 13,
                border: `1px solid ${enabled ? C.gold : "rgba(201,168,76,0.35)"}`,
                background: enabled ? C.gold : "transparent",
                position: "relative",
                display: "block",
              }}
            >
              <span
                style={{
                  position: "absolute",
                  top: 2,
                  left: enabled ? 20 : 2,
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  background: enabled ? "#0a0b0d" : "#a89d88",
                  transition: "left 0.15s ease",
                }}
              />
            </span>
          </button>
        </div>

        <div id={descriptionId} style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          <p
            style={{
              fontFamily: "var(--tl-sans)",
              fontSize: 15,
              lineHeight: 1.65,
              color: C.parchment,
              margin: 0,
            }}
          >
            {settings.INSIGHTS_BODY}
          </p>
          <p
            style={{
              fontFamily: "var(--tl-sans)",
              fontSize: 15,
              lineHeight: 1.65,
              color: C.parchment,
              margin: 0,
            }}
          >
            {settings.INSIGHTS_NEVER}
          </p>
        </div>
      </div>

      {note && (
        <p role="status" style={{ fontFamily: "var(--tl-sans)", fontSize: 14, lineHeight: 1.55, color: C.parchmentDim, margin: 0 }}>
          {note}
        </p>
      )}

      <div style={{ height: 1, background: C.line }} />

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <p
          style={{
            fontFamily: "var(--tl-sans)",
            fontSize: 15,
            lineHeight: 1.65,
            color: C.parchment,
            margin: 0,
          }}
        >
          {settings.SUPPORT_NOTE}
        </p>
        <SupportThroughline variant="button" />
        {settings.stripeSupportHref() ? (
          <p style={{ fontFamily: "var(--tl-sans)", fontSize: 13, lineHeight: 1.5, color: C.parchmentDim, margin: 0 }}>
            {settings.SUPPORT_DETAIL}
          </p>
        ) : null}
      </div>
    </section>
  );
}
