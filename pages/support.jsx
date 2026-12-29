import { useRouter } from "next/router";
import Nav from "../components/Nav";
import SeoHead from "../components/SeoHead";
import settings from "../lib/monetizationSettings";

const C = {
  bg: "#0a0b0d",
  card: "#12141c",
  gold: "#c9a84c",
  parchment: "#f3ead4",
  dim: "#cbbfa6",
};

export default function SupportPage() {
  const router = useRouter();
  const thanks = router.query.thanks === "1";
  const payHref = settings.stripeSupportHref();

  function goBack() {
    const idx = typeof window !== "undefined" ? window.history.state?.idx : null;
    if (typeof idx === "number" && idx > 0) {
      router.back();
      return;
    }
    router.push("/");
  }

  return (
    <>
      <SeoHead
        title={thanks ? "Thank you · Throughline" : "Support Throughline"}
        description="What support pays for, and why Throughline does not use ads, sell data, or put records behind a paywall."
      />
      <Nav />
      <main style={{ maxWidth: 720, margin: "0 auto", padding: "28px 16px 72px", color: C.parchment }}>
        <button
          type="button"
          onClick={goBack}
          style={{
            display: "inline-flex",
            alignItems: "center",
            fontFamily: "var(--tl-sans)",
            fontWeight: 700,
            fontSize: 15,
            color: "#1a1408",
            background: C.gold,
            border: 0,
            borderRadius: 6,
            padding: "12px 18px",
            cursor: "pointer",
          }}
        >
          Back
        </button>

        {thanks ? (
          <section style={{ marginTop: 22, background: C.card, borderRadius: 16, padding: 20, border: "1px solid rgba(201,168,76,0.28)" }}>
            <h1 style={{ fontFamily: "var(--tl-sans)", fontSize: 28, margin: "0 0 12px" }}>Thank you</h1>
            <p style={{ fontFamily: "var(--tl-sans)", fontSize: 16, lineHeight: 1.6, margin: 0 }}>
              Your support helps keep Throughline running. The records stay free to read.
            </p>
          </section>
        ) : (
          <>
            <h1 style={{ fontFamily: "var(--tl-sans)", fontSize: 32, margin: "22px 0 12px" }}>Support Throughline</h1>
            <p style={{ fontFamily: "var(--tl-sans)", fontSize: 16, lineHeight: 1.65, color: C.dim }}>
              Throughline shows who paid a member of Congress and how that member voted. You can read those records without paying.
            </p>

            <section style={{ marginTop: 18, background: C.card, borderRadius: 16, padding: 18 }}>
              <h2 style={{ fontFamily: "var(--tl-sans)", fontSize: 18, margin: "0 0 10px" }}>What support pays for</h2>
              <p style={{ fontFamily: "var(--tl-sans)", fontSize: 15, lineHeight: 1.65, margin: 0 }}>
                Support pays to run the site, to use public data sources such as the FEC and Congress.gov, and to keep those records current.
              </p>
            </section>

            <section style={{ marginTop: 14, background: C.card, borderRadius: 16, padding: 18 }}>
              <h2 style={{ fontFamily: "var(--tl-sans)", fontSize: 18, margin: "0 0 10px" }}>Why there are no ads, data sales, or paywalls</h2>
              <p style={{ fontFamily: "var(--tl-sans)", fontSize: 15, lineHeight: 1.65, margin: "0 0 10px" }}>
                Throughline does not make money from ads, from selling data, or from paywalls. That keeps the site independent, with no advertiser deciding what you see, and it protects your privacy.
              </p>
              <p style={{ fontFamily: "var(--tl-sans)", fontSize: 15, lineHeight: 1.65, margin: 0 }}>
                Sharing anonymized civic insights is off unless you turn it on. If you turn it on, Throughline may share strictly anonymized, aggregated trends, such as issue alignment and topic trends by state or district. It never shares your name, email, or individual profile, and you can turn it off anytime.
              </p>
            </section>

            <p style={{ fontFamily: "var(--tl-sans)", fontSize: 15, lineHeight: 1.65, marginTop: 16 }}>
              Throughline and Groundline are run together and share this support link.
            </p>

            {payHref ? (
              <a
                href={payHref}
                style={{
                  display: "inline-flex",
                  marginTop: 8,
                  fontFamily: "var(--tl-sans)",
                  fontWeight: 800,
                  fontSize: 16,
                  color: "#1a1408",
                  background: C.gold,
                  borderRadius: 6,
                  padding: "14px 20px",
                  textDecoration: "none",
                }}
              >
                Support Throughline
              </a>
            ) : (
              <p style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.dim }}>The payment page is not available right now.</p>
            )}

            <p style={{ fontFamily: "var(--tl-sans)", fontSize: 14, lineHeight: 1.55, color: C.dim, marginTop: 14 }}>
              If you leave Stripe without paying, use your browser Back button to return here.
            </p>
          </>
        )}
      </main>
    </>
  );
}
