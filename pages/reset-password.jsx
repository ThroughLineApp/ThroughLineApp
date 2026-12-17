import { useState, useEffect } from "react";
import { useRouter } from "next/router";
import supabase from "../lib/supabase";
import SeoHead from "../components/SeoHead";
import { recoveryLinkFromLocation, shouldShowPasswordReset } from "../lib/authFlow";

const C = {
  bg: "#0a0b0d", bgCard: "#11131a", bgDeep: "#0d0f14",
  gold: "#c9a84c", goldDim: "#8a6e30", goldBorder: "rgba(201,168,76,0.35)",
  parchment: "#e8dfc8", parchmentDim: "#a89d88", red: "#c94c4c", green: "#4ca87c",
};

const GLOBAL_STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@400;700;800&family=Playfair+Display:ital,wght@1,400&family=Figtree:wght@400;500;600&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0a0b0d; }
`;

// Captured at module load, before the Supabase client finishes reading the URL.
// A normal signed-in session is not enough to show the reset form.
let capturedRecovery = null;
let recoveryFromEvent = false;
const recoveryWaiters = new Set();

if (typeof window !== "undefined") {
  capturedRecovery = recoveryLinkFromLocation({
    hash: window.location.hash,
    search: window.location.search,
  });
  supabase.auth.onAuthStateChange((event) => {
    if (event !== "PASSWORD_RECOVERY") return;
    recoveryFromEvent = true;
    recoveryWaiters.forEach((notify) => notify());
  });
}

function clearRecoveryArrival() {
  capturedRecovery = null;
  recoveryFromEvent = false;
}

export default function ResetPassword() {
  const router = useRouter();
  const [password, setPassword]   = useState("");
  const [confirm, setConfirm]     = useState("");
  const [error, setError]         = useState(null);
  const [success, setSuccess]     = useState(false);
  const [loading, setLoading]     = useState(false);
  const [phase, setPhase]         = useState("checking");

  useEffect(() => {
    if (!router.isReady) return;
    let active = true;

    const showForm = () => {
      if (active) setPhase("form");
    };
    recoveryWaiters.add(showForm);

    const link = recoveryLinkFromLocation({
      hash: window.location.hash,
      search: window.location.search,
      query: router.query,
    });
    const hinted = Boolean(capturedRecovery?.isRecovery || recoveryFromEvent);
    const code = typeof router.query.code === "string" ? router.query.code : "";

    if (recoveryFromEvent || shouldShowPasswordReset({ link, hinted })) {
      showForm();
    }

    (async () => {
      if (link.tokenHash && link.type === "recovery" && !link.accessToken) {
        const { error: verifyError } = await supabase.auth.verifyOtp({
          token_hash: link.tokenHash,
          type: "recovery",
        });
        if (!active) return;
        setPhase(verifyError ? "invalid" : "form");
        return;
      }

      if (shouldShowPasswordReset({ link, hinted: hinted || recoveryFromEvent })) {
        showForm();
        return;
      }

      // PKCE links arrive as ?code= and then emit PASSWORD_RECOVERY.
      // An existing session without that event is not a reset link.
      if (code) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        if (!active || recoveryFromEvent) return;
        setPhase("invalid");
        return;
      }

      if (active) setPhase("invalid");
    })();

    return () => {
      active = false;
      recoveryWaiters.delete(showForm);
      setTimeout(() => {
        if (recoveryWaiters.size === 0) recoveryFromEvent = false;
      }, 0);
    };
  }, [router.isReady, router.query]);

  const handleReset = async () => {
    setError(null);
    if (!password || password.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (password !== confirm) { setError("Passwords don't match."); return; }
    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) { setError(updateError.message); return; }
    clearRecoveryArrival();
    setSuccess(true);
    setTimeout(() => router.push("/"), 3000);
  };

  const showForm = success || phase === "form";

  return (
    <div data-reset-password style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <SeoHead social={false} />
      <style>{GLOBAL_STYLES}</style>
      <div style={{ background: C.bgCard, border: `1px solid ${C.goldBorder}`, borderRadius: 2, padding: "32px 28px", maxWidth: 340, width: "100%", textAlign: "center" }}>
        <div style={{ fontFamily: "'Barlow Condensed', sans-serif", fontSize: 10, letterSpacing: "0.3em", color: C.gold, marginBottom: 10 }}>THROUGHLINE</div>
        <div style={{ fontFamily: "'Playfair Display', serif", fontStyle: "italic", fontSize: 20, color: C.parchment, lineHeight: 1.25, marginBottom: 24 }}>
          {success ? "Password updated" : "Set a new password"}
        </div>

        {success ? (
          <div>
            <svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="#c9a84c" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 16, display: "block", margin: "0 auto 16px" }}>
              <circle cx="12" cy="12" r="10"/>
              <polyline points="9,12 11,14 15,10"/>
            </svg>
            <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: C.parchmentDim, lineHeight: 1.7 }}>
              Your password has been updated. Redirecting you home…
            </div>
          </div>
        ) : phase === "checking" ? (
          <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: C.parchmentDim, lineHeight: 1.7 }}>
            Checking your reset link…
          </div>
        ) : !showForm ? (
          <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 13, color: C.parchmentDim, lineHeight: 1.7 }}>
            This reset link is invalid or has expired.{" "}
            <button onClick={() => router.push("/")} style={{ color: C.gold, background: "none", border: "none", cursor: "pointer", textDecoration: "underline" }}>Go home</button>
          </div>
        ) : (
          <>
            <input
              type="password"
              autoComplete="new-password"
              placeholder="New password (6+ characters)"
              value={password}
              onChange={e => { setPassword(e.target.value); setError(null); }}
              style={{ width: "100%", background: C.bgDeep, border: `1.5px solid ${C.goldBorder}`, borderRadius: 2, padding: "12px 14px", fontSize: 16, color: C.parchment, outline: "none", fontFamily: "'Figtree', sans-serif", marginBottom: 10 }}
            />
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Confirm new password"
              value={confirm}
              onChange={e => { setConfirm(e.target.value); setError(null); }}
              onKeyDown={e => e.key === "Enter" && handleReset()}
              style={{ width: "100%", background: C.bgDeep, border: `1.5px solid ${error ? C.red : C.goldBorder}`, borderRadius: 2, padding: "12px 14px", fontSize: 16, color: C.parchment, outline: "none", fontFamily: "'Figtree', sans-serif", marginBottom: 10 }}
            />
            {error && <div style={{ fontFamily: "'Figtree', sans-serif", fontSize: 11, color: C.red, marginBottom: 10 }}>{error}</div>}
            <button onClick={handleReset} disabled={loading}
              style={{ fontFamily: "'Barlow Condensed', sans-serif", fontWeight: 800, fontSize: 15, letterSpacing: "0.12em", color: C.bg, backgroundColor: loading ? C.goldDim : C.gold, border: "none", borderRadius: 2, padding: 13, cursor: loading ? "default" : "pointer", width: "100%" }}>
              {loading ? "UPDATING…" : "UPDATE PASSWORD →"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
