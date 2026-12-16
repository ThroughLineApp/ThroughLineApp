import { useEffect, useState } from "react";
import supabase from "../lib/supabase";

const RESPONSES = [
  { label: "Strongly Agree", value: "strongly_agree" },
  { label: "Agree", value: "agree" },
  { label: "Neutral", value: "neutral" },
  { label: "Disagree", value: "disagree" },
  { label: "Strongly Disagree", value: "strongly_disagree" },
];

const T = {
  bg: "#11131a",
  border: "rgba(201,168,76,0.15)",
  gold: "#c9a84c",
  text: "#e8dfc8",
  text2: "#a89d88",
  dark: "#0a0b0d",
};

export default function LivingBeliefCard({ user }) {
  const [prompt, setPrompt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [answered, setAnswered] = useState(false);
  const [selected, setSelected] = useState(null);
  const [saveError, setSaveError] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session?.access_token) {
        if (!cancelled) setLoading(false);
        return null;
      }
      return fetch("/api/living-beliefs", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
    }).then((res) => (res && res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        setPrompt(data?.prompt || null);
        setLoading(false);
      })
      .catch(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [user?.id]);

  const answer = async (value) => {
    if (!prompt || selected) return;
    setSelected(value);
    setSaveError(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/living-beliefs", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          prompt_id: prompt.id,
          response: value,
          dimension: prompt.dimension,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setSaveError(data.error || "Couldn't save this answer. Try again.");
        setSelected(null);
        return;
      }
      setAnswered(true);
    } catch (_) {
      setSaveError("Couldn't save this answer. Try again.");
      setSelected(null);
    }
  };

  if (loading || !user || !prompt) return null;

  return (
    <div style={{ background: T.bg, border: `1px solid ${T.border}`, borderRadius: 8, padding: 20, marginBottom: 16 }}>
      <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 11, letterSpacing: "0.2em", color: T.text2, textTransform: "uppercase" }}>
        In the news
      </div>
      {(prompt.topic || prompt.dimension) && (
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 10, color: T.gold, marginTop: 6 }}>
          {[prompt.topic, prompt.dimension].filter(Boolean).join(" · ")}
        </div>
      )}
      <div style={{ fontFamily: "'Playfair Display', serif", fontStyle: "italic", fontSize: 18, color: T.text, marginTop: 12, lineHeight: 1.4 }}>
        {prompt.prompt_text}
      </div>
      {answered ? (
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 12, color: T.text2, marginTop: 16 }}>
          Answer saved.
        </div>
      ) : (
        <>
          {saveError && (
            <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 12, color: "#c94c4c", marginTop: 16 }}>
              {saveError}
            </div>
          )}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 16 }}>
            {RESPONSES.map(({ label, value }) => (
              <button
                key={value}
                onClick={() => answer(value)}
                style={{
                  background: selected === value ? T.gold : T.dark,
                  border: `1px solid ${T.border}`,
                  color: selected === value ? T.dark : T.text2,
                  fontFamily: "'Barlow Condensed', sans-serif",
                  fontSize: 12,
                  padding: "8px 12px",
                  borderRadius: 4,
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
