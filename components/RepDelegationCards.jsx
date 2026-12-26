import { chamberLabel } from "../lib/chamber";

export default function RepDelegationCards({ zip, reps }) {
  if (!zip || !reps?.length) return null;
  return (
    <section aria-label="Your representatives" style={{ marginBottom: 20 }}>
      <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 800, fontSize: 18, color: "#e8dfc8", marginBottom: 10 }}>
        Your representatives
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
        {reps.map((rep) => (
          <a
            key={rep.bioguide_id || rep.name}
            href={rep.slug ? `/politician/${rep.slug}` : "/explore"}
            style={{
              display: "block",
              background: "#11131a",
              border: "1px solid rgba(201,168,76,0.18)",
              borderRadius: 8,
              padding: 12,
              color: "#e8dfc8",
              textDecoration: "none",
            }}
          >
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 14 }}>{rep.name}</div>
            <div style={{ fontFamily: "var(--tl-sans)", fontSize: 12, color: "#a89d88", marginTop: 4 }}>
              {[chamberLabel(rep.chamber), rep.state].filter(Boolean).join(" · ")}
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
