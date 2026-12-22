import { useEffect, useMemo, useState } from "react";
import Head from "next/head";

const C = {
  bg: "#0a0b0d",
  card: "#11131a",
  gold: "#c9a84c",
  parchment: "#e8dfc8",
  dim: "#a89d88",
};

export default function AdminCommentatorsPage({ preview }) {
  const [secret, setSecret] = useState("");
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const headers = useMemo(() => {
    const next = { "Content-Type": "application/json" };
    if (preview) next["x-admin-preview"] = "1";
    if (secret) next.Authorization = `Bearer ${secret}`;
    return next;
  }, [preview, secret]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const query = preview ? "?preview=1" : "";
      const response = await fetch(`/api/admin/commentators${query}`, { headers });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error || "Admin access required.");
        setRows([]);
      } else {
        setRows(payload.submissions || []);
      }
    } catch {
      setError("Could not load the queue.");
    }
    setLoading(false);
  };

  useEffect(() => {
    if (preview || secret) load();
    else setLoading(false);
  }, [preview]);

  const mark = async (id, status) => {
    const query = preview ? "?preview=1" : "";
    const response = await fetch(`/api/admin/commentators${query}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ id, status }),
    });
    if (response.ok) load();
  };

  return (
    <div style={{ minHeight: "100vh", background: C.bg, color: C.parchment, fontFamily: "var(--tl-sans)" }}>
      <Head>
        <title>Commentator queue · Throughline</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <div style={{ padding: 20, borderBottom: "1px solid rgba(201,168,76,0.15)" }}>
        <div style={{ fontWeight: 800, fontSize: 22 }}>Commentator submission queue</div>
        <div style={{ color: C.dim, marginTop: 4 }}>Provisional checks stay unpublished until editorial review.</div>
      </div>

      {!preview && !secret ? (
        <div style={{ maxWidth: 420, margin: "40px auto", padding: 20, background: C.card }}>
          <div style={{ fontWeight: 700, marginBottom: 10 }}>Admin access</div>
          <input
            type="password"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            placeholder="Admin secret"
            style={{ width: "100%", padding: 10, marginBottom: 12, background: "#0d0f14", color: C.parchment, border: "1px solid rgba(201,168,76,0.2)" }}
          />
          <button type="button" onClick={load} style={{ padding: "8px 14px", background: C.gold, border: "none", cursor: "pointer" }}>
            Open queue
          </button>
        </div>
      ) : null}

      <div style={{ padding: 20 }}>
        {loading ? <div style={{ color: C.dim }}>Loading…</div> : null}
        {error ? <div>{error}</div> : null}
        {rows.map((row) => (
          <div key={row.id} style={{ background: C.card, border: "1px solid rgba(201,168,76,0.12)", borderRadius: 10, padding: 14, marginBottom: 10 }}>
            <div style={{ fontWeight: 700 }}>{row.input_name}</div>
            <div style={{ color: C.dim, fontSize: 13, marginTop: 4 }}>{row.status} · {row.input_url || "No URL"}</div>
            {row.result_payload?.badge ? <div style={{ color: C.gold, marginTop: 6 }}>{row.result_payload.badge}</div> : null}
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <button type="button" onClick={() => mark(row.id, "needs_review")} style={{ padding: "6px 10px", cursor: "pointer" }}>Keep in review</button>
              <button type="button" onClick={() => mark(row.id, "completed")} style={{ padding: "6px 10px", cursor: "pointer" }}>Mark reviewed</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export async function getServerSideProps({ query }) {
  const previewEnabled = process.env.NODE_ENV !== "production" || process.env.ADMIN_PREVIEW === "1";
  const preview = previewEnabled && (query?.preview === "1" || process.env.ADMIN_PREVIEW === "1");
  return { props: { preview } };
}
