import { useState } from "react";
import { useRouter } from "next/router";
import Nav from "../../components/Nav";
import SeoHead from "../../components/SeoHead";

export default function SubmitCommentatorPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [confirmation, setConfirmation] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const response = await fetch("/api/commentators/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, url }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error || "Could not save this submission.");
        setSaving(false);
        return;
      }
      setConfirmation(payload);
    } catch {
      setError("Could not save this submission.");
    }
    setSaving(false);
  };

  return (
    <div style={{ minHeight: "100vh", background: "#0a0b0d", color: "#e8dfc8", paddingBottom: 88 }}>
      <SeoHead title="Submit a Commentator — Throughline" description="Submit a commentator or show for a sourced funding and ownership review." />
      <Nav />
      <div style={{ maxWidth: 560, margin: "0 auto", padding: 20 }}>
        <h1 style={{ fontFamily: "var(--tl-sans)", fontSize: 28, marginBottom: 8 }}>Submit a Commentator</h1>
        <p style={{ color: "#a89d88", lineHeight: 1.5, marginBottom: 18 }}>
          Send a commentator, anchor, podcast host, or show. The submission is queued for review. Any automated check stays provisional and is not published as a directory score.
        </p>

        {confirmation ? (
          <div style={{ background: "#11131a", border: "1px solid rgba(201,168,76,0.25)", borderRadius: 12, padding: 18 }}>
            <div style={{ fontWeight: 700, marginBottom: 8 }}>Submission queued for review</div>
            <p style={{ color: "#a89d88", lineHeight: 1.5, margin: 0 }}>
              {confirmation.message || "Your submission is queued for review."}
            </p>
            {confirmation.profileUrl ? (
              <button
                type="button"
                onClick={() => router.push(confirmation.profileUrl)}
                style={{ marginTop: 14, padding: "8px 14px", borderRadius: 6, border: "none", background: "#c9a84c", color: "#0a0b0d", cursor: "pointer", fontWeight: 700 }}
              >
                Open existing profile
              </button>
            ) : null}
            {confirmation.submissionId ? (
              <button
                type="button"
                onClick={() => router.push(`/commentators/submissions/${confirmation.submissionId}`)}
                style={{ marginTop: 14, marginLeft: confirmation.profileUrl ? 8 : 0, padding: "8px 14px", borderRadius: 6, border: "1px solid #c9a84c", background: "transparent", color: "#c9a84c", cursor: "pointer" }}
              >
                View submission status
              </button>
            ) : null}
          </div>
        ) : (
          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label style={{ fontSize: 13, color: "#a89d88" }}>
              Name or show
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Commentator or show name"
                style={{ display: "block", width: "100%", marginTop: 6, background: "#11131a", border: "1px solid rgba(201,168,76,0.2)", borderRadius: 8, padding: "10px 12px", color: "#e8dfc8" }}
              />
            </label>
            <label style={{ fontSize: 13, color: "#a89d88" }}>
              Channel or website URL (optional)
              <input
                value={url}
                onChange={(event) => setUrl(event.target.value)}
                placeholder="https://"
                style={{ display: "block", width: "100%", marginTop: 6, background: "#11131a", border: "1px solid rgba(201,168,76,0.2)", borderRadius: 8, padding: "10px 12px", color: "#e8dfc8" }}
              />
            </label>
            {error ? <div style={{ color: "#e8dfc8" }}>{error}</div> : null}
            <button
              type="submit"
              disabled={saving}
              style={{ padding: "10px 16px", borderRadius: 6, border: "none", background: "#c9a84c", color: "#0a0b0d", fontWeight: 700, cursor: "pointer" }}
            >
              {saving ? "Saving…" : "Submit for review"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
