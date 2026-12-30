import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Nav from "../../components/Nav";
import SeoHead from "../../components/SeoHead";
import { formatAmountFull } from "../../lib/feedUtils";

const C = { card: "#12141c", gold: "#c9a84c", parchment: "#f3ead4", dim: "#cbbfa6", teal: "#06b6d4" };

function formatDate(value) {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default function PacExplorerPage() {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!id) return;
    fetch(`/api/pac/${id}`)
      .then((res) => res.json())
      .then((body) => {
        if (body.error) setError(body.error);
        else setData(body);
      })
      .catch(() => setError("Could not load this committee."));
  }, [id]);

  const maxMonth = Math.max(1, ...((data?.months || []).map((row) => Number(row.amount) || 0)));

  return (
    <>
      <SeoHead title={data ? `${data.name} · Throughline` : "Committee · Throughline"} description="Committee recipients, totals over time, and votes by members the committee funded." />
      <Nav />
      <main style={{ maxWidth: 860, margin: "0 auto", padding: "24px 16px 72px", color: C.parchment }}>
        {error ? <p>{error}</p> : null}
        {!data && !error ? <p style={{ color: C.dim }}>Loading committee…</p> : null}
        {data ? (
          <>
            <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
              {data.logoUrl ? <img src={data.logoUrl} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }} style={{ maxWidth: 148, height: 72, objectFit: "contain", background: "#ffffff", borderRadius: 10, padding: 8, boxSizing: "border-box" }} /> : null}
              <div>
                <h1 style={{ fontFamily: "var(--tl-sans)", fontSize: 26, margin: 0 }}>{data.name}</h1>
                <div style={{ color: C.dim, marginTop: 6 }}>{data.connectedOrganization || data.pacId}</div>
              </div>
            </div>
            <p style={{ marginTop: 14 }}>Recorded receipts to members on file: {formatAmountFull(data.total)}</p>
            <a href={data.fecUrl} target="_blank" rel="noopener noreferrer" style={{ color: C.gold }}>FEC committee record</a>

            <section style={{ marginTop: 22, background: C.card, borderRadius: 16, padding: 16 }}>
              <h2 style={{ fontSize: 18, marginTop: 0 }}>Totals over time</h2>
              {data.months.length ? (
                <>
                <div style={{ display: "flex", justifyContent: "space-between", color: C.dim, fontSize: 12, marginBottom: 8 }}>
                  <span>$0</span>
                  <span>{formatAmountFull(maxMonth)}</span>
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", gap: 4, minHeight: 120 }}>
                  {data.months.map((row, index) => (
                    <div key={row.month} style={{ flex: 1, textAlign: "center", minWidth: 0 }}>
                      <div title={formatAmountFull(row.amount)} style={{ height: Math.max(8, Math.round((row.amount / maxMonth) * 80)), background: C.teal, borderRadius: "4px 4px 0 0" }} />
                      <div style={{ color: C.dim, fontSize: 9, marginTop: 4, height: 12, whiteSpace: "nowrap" }}>{index % 2 === 0 ? row.month.slice(2) : "\u00a0"}</div>
                    </div>
                  ))}
                </div>
                </>
              ) : <p style={{ color: C.dim }}>No dated gifts are on file for this chart.</p>}
            </section>

            <section style={{ marginTop: 16, background: C.card, borderRadius: 16, padding: 16 }}>
              <h2 style={{ fontSize: 18, marginTop: 0 }}>Recipients</h2>
              {data.recipients.map((row) => (
                <div key={row.politicianId} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "8px 0", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                  {row.slug ? <a href={`/politician/${row.slug}`} style={{ color: C.parchment }}>{row.name}</a> : <span>{row.name}</span>}
                  <span>{formatAmountFull(row.amount)}</span>
                </div>
              ))}
            </section>

            <section style={{ marginTop: 16, background: C.card, borderRadius: 16, padding: 16 }}>
              <h2 style={{ fontSize: 18, marginTop: 0 }}>Votes by members this committee funded</h2>
              {data.votes.length ? data.votes.map((row) => {
                const title = row.billTitle;
                return (
                  <div key={`${row.politicianName}-${row.billId || title}-${row.voteDate}`} style={{ padding: "10px 0", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
                    <div>{row.politicianName} · Voted {row.howVoted || "on"} · {title} · {formatDate(row.voteDate)}</div>
                    <div style={{ display: "flex", gap: 12, marginTop: 4 }}>
                      {row.receiptHref ? <a href={row.receiptHref} style={{ color: C.gold, fontSize: 13 }}>Receipt</a> : null}
                      {row.voteUrl ? <a href={row.voteUrl} target="_blank" rel="noopener noreferrer" style={{ color: C.gold, fontSize: 13 }}>Roll call</a> : null}
                    </div>
                  </div>
                );
              }) : <p style={{ color: C.dim }}>No matched votes are on file for members this committee funded.</p>}
            </section>
          </>
        ) : null}
      </main>
    </>
  );
}
