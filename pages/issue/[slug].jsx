import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Nav from "../../components/Nav";
import SeoHead from "../../components/SeoHead";
import { useAuth } from "../../lib/auth";
import { formatAmountFull } from "../../lib/feedUtils";

function formatDate(value) {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export default function IssuePage() {
  const router = useRouter();
  const slug = typeof router.query.slug === "string" ? router.query.slug : "";
  const { followIssue, unfollowIssue, isFollowingIssue } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const following = slug ? isFollowingIssue(slug) : false;

  useEffect(() => {
    if (!slug) return;
    fetch(`/api/issue/${slug}`)
      .then((res) => res.json())
      .then((body) => {
        if (body.error) setError(body.error);
        else setData(body);
      })
      .catch(() => setError("Could not load this issue."));
  }, [slug]);

  const toggleFollow = async () => {
    if (!slug) return;
    if (following) await unfollowIssue(slug);
    else await followIssue(slug);
  };

  const turnOnAlerts = async () => {
    if (!slug) return;
    const ok = following || await followIssue(slug);
    if (ok) router.push("/alerts");
  };

  return (
    <>
      <SeoHead title={data ? `${data.label} · Throughline` : "Issue · Throughline"} description="Recorded donations and votes for this issue, with follow and alerts." />
      <Nav />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "28px 16px 80px", color: "#f3ead4" }}>
        <a href="/issues" style={{ color: "#c9a84c" }}>All issues</a>
        {error ? <p>{error}</p> : null}
        {!data && !error ? <p style={{ color: "#cbbfa6" }}>Loading issue…</p> : null}
        {data ? (
          <>
            <h1 style={{ fontFamily: "var(--tl-sans)", fontSize: 28 }}>{data.label}</h1>
            <p style={{ color: "#cbbfa6", lineHeight: 1.5 }}>
              These receipts pair a recorded committee gift with a later vote on this issue. Following this issue turns on alerts for new matches.
            </p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 18 }}>
              <button type="button" onClick={toggleFollow} style={{ background: "transparent", border: "1px solid #c9a84c", color: "#c9a84c", borderRadius: 6, padding: "8px 14px", cursor: "pointer" }}>
                {following ? "Following" : "Follow this issue"}
              </button>
              <button type="button" onClick={turnOnAlerts} style={{ background: "#c9a84c", border: "none", color: "#1a1408", borderRadius: 6, padding: "8px 14px", cursor: "pointer", fontWeight: 700 }}>
                Get alerts
              </button>
            </div>
            {data.receipts.length ? data.receipts.map((row) => (
              <article key={row.id} style={{ background: "#12141c", borderRadius: 12, padding: 14, marginBottom: 10 }}>
                <div style={{ fontWeight: 700 }}>{row.politicianName}</div>
                <div style={{ color: "#cbbfa6", marginTop: 4 }}>{row.shortTitle}</div>
                <div style={{ marginTop: 6 }}>
                  {formatAmountFull(row.amount)} from {row.donorName} on {formatDate(row.donationDate)}. Voted {row.howVoted || "on"} on {formatDate(row.voteDate)}.
                </div>
                <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
                  {row.receiptHref ? <a href={row.receiptHref} style={{ color: "#c9a84c" }}>Receipt</a> : null}
                  {row.fecUrl ? <a href={row.fecUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#c9a84c" }}>FEC record</a> : null}
                  {row.voteUrl ? <a href={row.voteUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#c9a84c" }}>Roll call</a> : null}
                </div>
              </article>
            )) : <p style={{ color: "#cbbfa6" }}>No matched receipts are on file for this issue yet.</p>}
          </>
        ) : null}
      </main>
    </>
  );
}
