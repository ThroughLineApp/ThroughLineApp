import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Nav from "../../../components/Nav";
import { FundingIndicators, MediaBadge } from "../../../components/media/MediaBadges";
import ReceiptList from "../../../components/media/ReceiptList";

function levelFromLabel(label, axis) {
  if (axis === "transparency") {
    if (label === "Undisclosed Funding") return "high";
    if (label === "Partially Transparent") return "mid";
    return "low";
  }
  if (label === "Documented Conflict") return "high";
  if (label === "No Documented Conflict") return "low";
  return "mid";
}

export default function SubmissionStatusPage() {
  const router = useRouter();
  const [payload, setPayload] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!router.isReady) return;
    const id = Array.isArray(router.query.id) ? router.query.id[0] : router.query.id;
    if (!id) return;
    let cancelled = false;
    const load = () => {
      fetch(`/api/commentators/submissions/${id}`)
        .then((response) => response.json().then((body) => ({ ok: response.ok, body })))
        .then(({ ok, body }) => {
          if (cancelled) return;
          if (!ok) setError(body.error || "Could not load this submission.");
          else setPayload(body);
        })
        .catch(() => {
          if (!cancelled) setError("Could not load this submission.");
        });
    };
    load();
    const timer = setInterval(load, 2500);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [router.isReady, router.query.id]);

  const result = payload?.result;
  const assessment = result?.transparencyLabel && result?.influenceLabel
    ? {
        transparency_label: result.transparencyLabel,
        influence_label: result.influenceLabel,
        transparency_level: levelFromLabel(result.transparencyLabel, "transparency"),
        influence_level: levelFromLabel(result.influenceLabel, "influence"),
      }
    : null;

  return (
    <div style={{ minHeight: "100vh", background: "#0a0b0d", color: "#e8dfc8", paddingBottom: 88 }}>
      <Head>
        <title>Submission status · Throughline</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      <Nav />
      <div style={{ maxWidth: 640, margin: "0 auto", padding: 20 }}>
        <h1 style={{ fontSize: 26, marginBottom: 8 }}>Submission status</h1>
        {error ? <div>{error}</div> : null}
        {!payload && !error ? <div style={{ color: "#a89d88" }}>Loading…</div> : null}
        {payload ? (
          <div style={{ background: "#11131a", border: "1px solid rgba(201,168,76,0.2)", borderRadius: 12, padding: 16 }}>
            <div style={{ fontWeight: 700 }}>{payload.inputName}</div>
            <div style={{ color: "#a89d88", marginTop: 6 }}>Queued for review · {payload.status}</div>
            {result?.badge ? (
              <div style={{ marginTop: 12, padding: "8px 10px", borderRadius: 8, background: "rgba(201,168,76,0.1)", color: "#c9a84c", fontWeight: 700 }}>
                {result.badge}
              </div>
            ) : (
              <p style={{ color: "#a89d88", lineHeight: 1.5 }}>
                {result?.note || "This submission is queued for editorial review."}
              </p>
            )}
            {result?.automated ? (
              <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <MediaBadge category={result.mediaCategory || "Independent"} />
                  <FundingIndicators assessment={assessment} />
                </div>
                {result.bio ? <p style={{ margin: 0, lineHeight: 1.45 }}>{result.bio}</p> : null}
                {result.parentOrFundingModel ? <div style={{ color: "#a89d88" }}>{result.parentOrFundingModel}</div> : null}
                <ReceiptList receipts={(result.receipts || []).map((receipt, index) => ({ ...receipt, id: String(index), kind: "funding" }))} />
                {result.subjectResponseNote ? (
                  <div style={{ fontSize: 13, lineHeight: 1.45 }}>Subject response: {result.subjectResponseNote}</div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
