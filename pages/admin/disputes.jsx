import { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import disputesLib from "../../lib/disputes";

const { STATUS_LABELS, OUTCOME_LABELS, RESOLUTION_OUTCOMES, STATUSES } = disputesLib;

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

function statusColor(status) {
  if (status === "resolved") return C.green;
  if (status === "under_review") return C.gold;
  return C.parchmentDim;
}

export default function AdminDisputesPage({ preview }) {
  const [secret, setSecret] = useState("");
  const [groups, setGroups] = useState([]);
  const [selectedKey, setSelectedKey] = useState(null);
  const [selectedDisputeId, setSelectedDisputeId] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    status: "submitted",
    resolutionOutcome: "",
    adminResolutionNote: "",
    adminSourceUrls: "",
    publishPublicNote: false,
  });

  const headers = useMemo(() => {
    const next = { "Content-Type": "application/json" };
    if (preview) next["x-admin-preview"] = "1";
    if (secret) next.Authorization = `Bearer ${secret}`;
    return next;
  }, [preview, secret]);

  const selectedGroup = groups.find((group) => group.key === selectedKey) || groups[0] || null;
  const selectedDispute = selectedGroup?.disputes?.find((row) => row.id === selectedDisputeId)
    || selectedGroup?.disputes?.[0]
    || null;

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const query = preview ? "?preview=1" : "";
      const response = await fetch(`/api/admin/disputes${query}`, { headers });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error || "Admin access required.");
        setGroups([]);
        setLoading(false);
        return;
      }
      setGroups(payload.groups || []);
      if (!selectedKey && payload.groups?.[0]) setSelectedKey(payload.groups[0].key);
    } catch {
      setError("Could not load disputes.");
    }
    setLoading(false);
  };

  useEffect(() => {
    if (preview || secret) load();
    else setLoading(false);
  }, [preview]);

  useEffect(() => {
    if (!selectedDispute) return;
    setSelectedDisputeId(selectedDispute.id);
    setForm({
      status: selectedDispute.status || "submitted",
      resolutionOutcome: selectedDispute.resolution_outcome || "",
      adminResolutionNote: selectedDispute.admin_resolution_note || "",
      adminSourceUrls: Array.isArray(selectedDispute.admin_source_urls)
        ? selectedDispute.admin_source_urls.join("\n")
        : "",
      publishPublicNote: Boolean(selectedDispute.publish_public_note),
    });
  }, [selectedDispute?.id]);

  const save = async () => {
    if (!selectedDispute) return;
    setSaving(true);
    setError(null);
    try {
      const query = preview ? "?preview=1" : "";
      const response = await fetch(`/api/admin/disputes/${selectedDispute.id}${query}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          status: form.status,
          resolutionOutcome: form.resolutionOutcome || null,
          adminResolutionNote: form.adminResolutionNote,
          adminSourceUrls: form.adminSourceUrls,
          publishPublicNote: form.publishPublicNote,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error || "Could not save this review.");
        setSaving(false);
        return;
      }
      await load();
    } catch {
      setError("Could not save this review.");
    }
    setSaving(false);
  };

  return (
    <>
      <Head>
        <title>Dispute review · Throughline</title>
      </Head>
      <div style={{ background: C.bg, color: C.parchment, minHeight: "100vh", fontFamily: "var(--tl-sans)" }}>
        <div style={{ padding: "14px 20px 10px", borderBottom: `1px solid ${C.goldBorderDim}` }}>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 22 }}>Dispute review</div>
          <div style={{ fontSize: 13, color: C.parchmentDim, marginTop: 4 }}>
            Grouped by politician, issue, and record type. Highest open counts appear first.
          </div>
        </div>

        {!preview && !secret && (
          <div style={{ maxWidth: 420, margin: "40px auto", padding: 20, background: C.bgCard, border: `1px solid ${C.goldBorderDim}` }}>
            <div style={{ fontWeight: 700, marginBottom: 10 }}>Admin access</div>
            <input
              type="password"
              value={secret}
              onChange={(event) => setSecret(event.target.value)}
              placeholder="Admin secret"
              style={{ ...inputStyle, marginBottom: 12 }}
            />
            <button
              type="button"
              onClick={load}
              style={{ width: "100%", padding: "10px 0", background: C.gold, color: C.bg, border: "none", fontWeight: 700, cursor: "pointer" }}
            >
              OPEN QUEUE
            </button>
            {error && <div style={{ color: C.red, marginTop: 10, fontSize: 13 }}>{error}</div>}
          </div>
        )}

        {(preview || secret) && (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(280px, 1fr) minmax(320px, 1.2fr)", gap: 16, padding: 16, alignItems: "start" }}>
            <div style={{ background: C.bgCard, border: `1px solid ${C.goldBorderDim}`, minHeight: 480, maxHeight: "calc(100vh - 140px)", overflowY: "auto" }}>
              <div style={{ padding: "12px 14px", borderBottom: `1px solid ${C.goldBorderDim}`, fontSize: 12, letterSpacing: "0.12em", color: C.parchmentDim }}>
                GROUPED QUEUE
              </div>
              {loading && <div style={{ padding: 16, color: C.parchmentDim }}>Loading…</div>}
              {!loading && groups.length === 0 && (
                <div style={{ padding: 16, color: C.parchmentDim }}>No disputes are queued yet.</div>
              )}
              {groups.map((group) => (
                <button
                  key={group.key}
                  type="button"
                  onClick={() => {
                    setSelectedKey(group.key);
                    setSelectedDisputeId(group.disputes[0]?.id || null);
                  }}
                  style={{
                    display: "block",
                    width: "100%",
                    textAlign: "left",
                    padding: "12px 14px",
                    background: selectedGroup?.key === group.key ? "rgba(201,168,76,0.08)" : "transparent",
                    border: "none",
                    borderBottom: `1px solid ${C.goldBorderDim}`,
                    cursor: "pointer",
                    color: C.parchment,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>{group.politicianName}</div>
                    <div style={{ fontSize: 11, color: statusColor(group.status) }}>{STATUS_LABELS[group.status]}</div>
                  </div>
                  <div style={{ fontSize: 12, color: C.gold, marginTop: 4 }}>{group.targetLabel}</div>
                  <div style={{ fontSize: 12, color: C.parchmentDim, marginTop: 4 }}>
                    {group.openDisputes} open · {group.totalDisputes} total
                  </div>
                  <div style={{ fontSize: 12, color: C.parchmentDim, marginTop: 6, lineHeight: 1.45 }}>
                    {group.latestUserNote}
                  </div>
                </button>
              ))}
            </div>

            <div style={{ background: C.bgCard, border: `1px solid ${C.goldBorderDim}`, padding: 16, maxHeight: "calc(100vh - 140px)", overflowY: "auto" }}>
              {!selectedGroup ? (
                <div style={{ color: C.parchmentDim }}>Select a disputed item.</div>
              ) : (
                <>
                  <div style={{ fontWeight: 800, fontSize: 18 }}>{selectedGroup.politicianName}</div>
                  <div style={{ color: C.gold, fontSize: 13, marginTop: 4 }}>{selectedGroup.targetLabel}</div>
                  <div style={{ color: C.parchmentDim, fontSize: 12, marginTop: 6 }}>
                    {selectedGroup.openDisputes} open · {selectedGroup.totalDisputes} total
                  </div>

                  <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8, maxHeight: 150, overflowY: "auto" }}>
                    {selectedGroup.disputes.map((dispute) => (
                      <button
                        key={dispute.id}
                        type="button"
                        onClick={() => setSelectedDisputeId(dispute.id)}
                        style={{
                          textAlign: "left",
                          padding: 12,
                          background: selectedDispute?.id === dispute.id ? C.bgDeep : "transparent",
                          border: `1px solid ${selectedDispute?.id === dispute.id ? C.goldBorder : C.goldBorderDim}`,
                          color: C.parchment,
                          cursor: "pointer",
                        }}
                      >
                        <div style={{ fontSize: 11, color: statusColor(dispute.status), marginBottom: 6 }}>
                          {STATUS_LABELS[dispute.status]} · {new Date(dispute.created_at).toLocaleString()}
                        </div>
                        <div style={{ fontSize: 14, lineHeight: 1.5 }}>{dispute.user_note}</div>
                        {dispute.suggested_source_url && (
                          <div style={{ fontSize: 12, color: C.gold, marginTop: 6 }}>{dispute.suggested_source_url}</div>
                        )}
                        {selectedDispute?.id === dispute.id && (
                          <div style={{ fontSize: 12, color: C.parchmentDim, marginTop: 8, whiteSpace: "pre-wrap", lineHeight: 1.45, maxHeight: 72, overflow: "auto" }}>
                            {dispute.ai_initial_response}
                          </div>
                        )}
                      </button>
                    ))}
                  </div>

                  {selectedDispute && (
                    <div style={{ marginTop: 18 }}>
                      <div style={{ fontSize: 12, letterSpacing: "0.12em", color: C.parchmentDim, marginBottom: 8 }}>RESOLUTION</div>
                      <label style={{ display: "block", marginBottom: 12 }}>
                        <div style={{ fontSize: 12, color: C.parchmentDim, marginBottom: 6 }}>Status</div>
                        <select
                          value={form.status}
                          onChange={(event) => setForm((prev) => ({ ...prev, status: event.target.value }))}
                          style={inputStyle}
                        >
                          {STATUSES.map((status) => (
                            <option key={status} value={status}>{STATUS_LABELS[status]}</option>
                          ))}
                        </select>
                      </label>
                      <label style={{ display: "block", marginBottom: 12 }}>
                        <div style={{ fontSize: 12, color: C.parchmentDim, marginBottom: 6 }}>Resolution outcome</div>
                        <select
                          value={form.resolutionOutcome}
                          onChange={(event) => setForm((prev) => ({ ...prev, resolutionOutcome: event.target.value }))}
                          style={inputStyle}
                        >
                          <option value="">Select an outcome</option>
                          {RESOLUTION_OUTCOMES.map((outcome) => (
                            <option key={outcome} value={outcome}>{OUTCOME_LABELS[outcome]}</option>
                          ))}
                        </select>
                      </label>
                      <label style={{ display: "block", marginBottom: 12 }}>
                        <div style={{ fontSize: 12, color: C.parchmentDim, marginBottom: 6 }}>Admin resolution note</div>
                        <textarea
                          rows={2}
                          value={form.adminResolutionNote}
                          onChange={(event) => setForm((prev) => ({ ...prev, adminResolutionNote: event.target.value }))}
                          style={{ ...inputStyle, resize: "vertical" }}
                        />
                      </label>
                      <label style={{ display: "block", marginBottom: 12 }}>
                        <div style={{ fontSize: 12, color: C.parchmentDim, marginBottom: 6 }}>Source URLs</div>
                        <textarea
                          rows={1}
                          value={form.adminSourceUrls}
                          onChange={(event) => setForm((prev) => ({ ...prev, adminSourceUrls: event.target.value }))}
                          placeholder="One URL per line"
                          style={{ ...inputStyle, resize: "vertical" }}
                        />
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, fontSize: 13 }}>
                        <input
                          type="checkbox"
                          checked={form.publishPublicNote}
                          onChange={(event) => setForm((prev) => ({ ...prev, publishPublicNote: event.target.checked }))}
                        />
                        Publish verified note to politician page
                      </label>
                      {error && <div style={{ color: C.red, fontSize: 13, marginBottom: 10 }}>{error}</div>}
                      <button
                        type="button"
                        onClick={save}
                        disabled={saving}
                        style={{ width: "100%", padding: "11px 0", background: C.gold, color: C.bg, border: "none", fontWeight: 700, cursor: "pointer" }}
                      >
                        {saving ? "SAVING…" : "SAVE REVIEW"}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <style>{`
        .tl-site-footer { display: none !important; }
        @media (max-width: 860px) {
          div[style*="grid-template-columns"] { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </>
  );
}

export async function getServerSideProps({ query }) {
  const previewEnabled = process.env.NODE_ENV !== "production" || process.env.ADMIN_PREVIEW === "1";
  const preview = previewEnabled && (query?.preview === "1" || process.env.ADMIN_PREVIEW === "1");
  return { props: { preview } };
}
