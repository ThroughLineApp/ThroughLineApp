import Nav from "../components/Nav";
import SeoHead from "../components/SeoHead";
import issueLabels from "../lib/issueLabels";

const { DIMENSION_LABELS } = issueLabels;

export default function IssuesPage() {
  return (
    <>
      <SeoHead title="Issues · Throughline" description="Follow an issue and get alerts when a recorded donation and vote match it." />
      <Nav />
      <main style={{ maxWidth: 760, margin: "0 auto", padding: "28px 16px 80px", color: "#f3ead4" }}>
        <h1 style={{ fontFamily: "var(--tl-sans)", fontSize: 28, marginTop: 0 }}>Issues</h1>
        <p style={{ color: "#cbbfa6", lineHeight: 1.5 }}>Follow an issue to get alerts when a member's recorded gift and vote line up with it.</p>
        <div style={{ display: "grid", gap: 10 }}>
          {Object.entries(DIMENSION_LABELS).map(([slug, label]) => (
            <a key={slug} href={`/issue/${slug}`} style={{ display: "block", padding: "14px 16px", borderRadius: 10, border: "1px solid rgba(201,168,76,0.28)", color: "#f3ead4", textDecoration: "none", background: "#12141c" }}>
              {label}
            </a>
          ))}
        </div>
      </main>
    </>
  );
}
