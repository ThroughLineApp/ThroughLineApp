import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import supabase from "../lib/supabase";
import ZipPrompt from "./ZipPrompt";
import { PRIMARY } from "../lib/buttons";
import { loadOrCreateProfile, redirectAfterSignIn } from "../lib/authFlow";

const C = {
  bg: "#0A0B0D",
  bgCard: "#111318",
  bgDeep: "#0d0f14",
  gold: "#C9A84C",
  goldDim: "#8a6e30",
  goldBorder: "rgba(201,168,76,0.35)",
  parchment: "#F0ECE4",
  parchmentDim: "#9A9488",
  green: "#4CAF7D",
  red: "#E05C4B",
};

export default function AuthModal({ message, onDismiss, initialMode = "signin" }) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode === "signup" ? "signup" : "signin");
  const [signInId, setSignInId] = useState("");
  const [signInPassword, setSignInPassword] = useState("");
  const [signUpUsername, setSignUpUsername] = useState("");
  const [signUpEmail, setSignUpEmail] = useState("");
  const [signUpPassword, setSignUpPassword] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [showSignInPw, setShowSignInPw] = useState(false);
  const [showSignUpPw, setShowSignUpPw] = useState(false);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onDismiss]);

  const inputStyle = {
    width: "100%", background: C.bgDeep,
    border: `1.5px solid ${C.goldBorder}`, borderRadius: 4,
    padding: "12px 14px", fontSize: 16, color: C.parchment,
    outline: "none", fontFamily: "var(--tl-sans)", marginBottom: 10,
    boxSizing: "border-box", display: "block",
  };

  const clearFields = () => {
    setSignInId("");
    setSignInPassword("");
    setSignUpUsername("");
    setSignUpEmail("");
    setSignUpPassword("");
    setForgotEmail("");
    setShowSignInPw(false);
    setShowSignUpPw(false);
    setError(null);
  };

  const switchMode = (next) => {
    const carriedEmail = signInId.includes("@") ? signInId.trim() : "";
    clearFields();
    if (next === "forgot" && carriedEmail) setForgotEmail(carriedEmail);
    setMode(next);
  };

  const handleSignIn = async (event) => {
    event?.preventDefault?.();
    setError(null);
    const trimmedId = signInId.trim();
    if (!trimmedId) { setError("Enter your email or username."); return; }
    if (!signInPassword || signInPassword.length < 6) { setError("Password must be 6+ characters."); return; }
    setLoading(true);

    try {
      let signedInUser = null;

      if (!trimmedId.includes("@")) {
        const res = await fetch("/api/auth/username", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "signin", username: trimmedId, password: signInPassword }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.access_token || !data.refresh_token) {
          setError("Sign in failed. Please try again.");
          return;
        }
        const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        });
        if (sessionError) {
          setError("Sign in failed. Please try again.");
          return;
        }
        signedInUser = sessionData?.user || sessionData?.session?.user || null;
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: trimmedId,
          password: signInPassword,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        signedInUser = data?.user || data?.session?.user || null;
      }

      if (!signedInUser) {
        setError("Sign in failed. Please try again.");
        return;
      }

      let redirectTo = "/profile";
      try {
        const saved = await loadOrCreateProfile(supabase, signedInUser);
        redirectTo = saved.redirectTo || redirectAfterSignIn(saved.profile);
      } catch (err) {
        console.error("Profile load failed:", err);
      }

      onDismiss();
      router.push(redirectTo);
    } catch {
      setError("Sign in failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async (event) => {
    event?.preventDefault?.();
    setError(null);
    const trimmedUsername = signUpUsername.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(trimmedUsername)) {
      setError("Username must be 3–20 characters: letters, numbers, underscores only."); return;
    }
    if (!signUpEmail || !signUpEmail.includes("@")) { setError("Enter a valid email."); return; }
    if (!signUpPassword || signUpPassword.length < 6) { setError("Password must be 6+ characters."); return; }
    setLoading(true);

    try {
      const res = await fetch("/api/auth/username", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "check", username: trimmedUsername }),
      });
      if (!res.ok) {
        setError("Username check failed. Please try again.");
        return;
      }
      const check = await res.json();
      if (check.available === false) {
        setError("That username is taken. Try another.");
        return;
      }

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: signUpEmail, password: signUpPassword,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/confirm`,
          data: { username: trimmedUsername },
        }
      });
      if (signUpError) {
        const msg = signUpError.message?.toLowerCase() || "";
        if (msg.includes("already registered") || msg.includes("already exists")) {
          setError("An account with this email already exists. Sign in instead.");
        } else {
          setError(signUpError.message);
        }
        return;
      }

      // Reserve the username before email confirmation. This write does not
      // include quiz_level, so it cannot reset an existing quiz.
      if (data?.user) {
        const { error: profileError } = await supabase
          .from("profiles")
          .upsert(
            { id: data.user.id, username: trimmedUsername },
            { onConflict: "id" }
          );
        if (profileError?.code === "23505") {
          setError("That username is taken. Try another.");
          return;
        }
      }

      setMode("signup_success");
    } catch {
      setError("Username check failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = async (event) => {
    event?.preventDefault?.();
    setError(null);
    if (!forgotEmail || !forgotEmail.includes("@")) { setError("Enter your email address."); return; }
    setLoading(true);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(forgotEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (resetError) { setError(resetError.message); return; }
    setMode("forgot_sent");
  };

  return (
    <div onClick={onDismiss} style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)",
      zIndex: 500, display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <div onClick={e => e.stopPropagation()} style={{
        background: C.bgCard, border: `1px solid ${C.goldBorder}`,
        borderRadius: 8, padding: "32px 28px", maxWidth: 360,
        width: "90%", textAlign: "center",
      }}>
        <div style={{
          fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 11,
          letterSpacing: "0.25em", color: C.gold, marginBottom: 10,
        }}>THROUGHLINE</div>

        {mode === "signin" && (
          <form onSubmit={handleSignIn} noValidate>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 20, letterSpacing: "0.05em", color: C.parchment, marginBottom: 6 }}>
              {message || "Sign in to Throughline"}
            </div>
            <p style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, marginBottom: 20, lineHeight: 1.5 }}>
              Don't have an account?{" "}
              <span onClick={() => switchMode("signup")}
                style={{ color: C.gold, cursor: "pointer", textDecoration: "underline" }}>
                Create one →
              </span>
            </p>
            <input
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Email or username"
              value={signInId}
              onChange={e => { setSignInId(e.target.value); setError(null); }}
              style={inputStyle}
            />
            <div style={{ position: "relative", marginBottom: 10 }}>
              <input
                type={showSignInPw ? "text" : "password"}
                name="password"
                autoComplete="current-password"
                placeholder="Password"
                value={signInPassword}
                onChange={e => { setSignInPassword(e.target.value); setError(null); }}
                style={{ ...inputStyle, marginBottom: 0, borderColor: error ? C.red : C.goldBorder, paddingRight: 52 }}
              />
              <button onClick={() => setShowSignInPw(v => !v)} type="button" style={{
                position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
                fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim,
                background: "transparent", border: "none", cursor: "pointer", padding: 0,
              }}>{showSignInPw ? "Hide" : "Show"}</button>
            </div>
            {error && <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.red, marginBottom: 10 }}>{error}</div>}
            <button type="submit" disabled={loading} style={{
              ...PRIMARY, fontSize: 14,
              background: loading ? C.goldDim : C.gold,
              padding: "13px 0", width: "100%",
              cursor: loading ? "default" : "pointer",
              marginBottom: 12, touchAction: "manipulation",
            }}>{loading ? "SIGNING IN…" : "SIGN IN →"}</button>
            <button type="button" onClick={() => switchMode("forgot")} style={{
              fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim,
              background: "none", border: "none", textDecoration: "underline",
              cursor: "pointer", display: "block", width: "100%", marginBottom: 8,
            }}>Forgot your password?</button>
            <button type="button" onClick={onDismiss} style={{
              fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim,
              background: "none", border: "none", textDecoration: "underline", cursor: "pointer",
            }}>Maybe later</button>
          </form>
        )}

        {mode === "signup" && (
          <form onSubmit={handleSignUp} noValidate>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 20, letterSpacing: "0.05em", color: C.parchment, marginBottom: 6 }}>
              Create your free account
            </div>
            <p style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, marginBottom: 20, lineHeight: 1.5 }}>
              {message || "Your username is how others see you in the feed and discussions."}
            </p>
            <input
              type="text"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Username (letters, numbers, underscores)"
              value={signUpUsername}
              onChange={e => { setSignUpUsername(e.target.value); setError(null); }}
              style={inputStyle}
            />
            <input
              type="email"
              name="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Email address"
              value={signUpEmail}
              onChange={e => { setSignUpEmail(e.target.value); setError(null); }}
              style={inputStyle}
            />
            <div style={{ position: "relative", marginBottom: 10 }}>
              <input
                type={showSignUpPw ? "text" : "password"}
                name="new-password"
                autoComplete="new-password"
                placeholder="Password (6+ characters)"
                value={signUpPassword}
                onChange={e => { setSignUpPassword(e.target.value); setError(null); }}
                style={{ ...inputStyle, marginBottom: 0, borderColor: error ? C.red : C.goldBorder, paddingRight: 52 }}
              />
              <button onClick={() => setShowSignUpPw(v => !v)} type="button" style={{
                position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
                fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim,
                background: "transparent", border: "none", cursor: "pointer", padding: 0,
              }}>{showSignUpPw ? "Hide" : "Show"}</button>
            </div>
            {error && <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.red, marginBottom: 10 }}>{error}</div>}
            <button type="submit" disabled={loading} style={{
              ...PRIMARY, fontSize: 14,
              background: loading ? C.goldDim : C.gold,
              padding: "13px 0", width: "100%",
              cursor: loading ? "default" : "pointer",
              marginBottom: 12, touchAction: "manipulation",
            }}>{loading ? "CREATING ACCOUNT…" : "CREATE ACCOUNT →"}</button>
            <button type="button" onClick={() => switchMode("signin")} style={{
              fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim,
              background: "none", border: "none", textDecoration: "underline", cursor: "pointer",
            }}>← Already have an account? Sign in</button>
          </form>
        )}

        {mode === "signup_success" && (<>
          <div style={{ fontSize: 32, color: C.green, marginBottom: 12 }}>✓</div>
          <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 18, letterSpacing: "0.05em", color: C.parchment, marginBottom: 8 }}>
            Account created.
          </div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, lineHeight: 1.7, marginBottom: 12 }}>
            We sent a confirmation email to{" "}
            <strong style={{ color: C.parchment }}>{signUpEmail}</strong>.
            Click the link to activate your account, then come back and sign in.
          </div>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: "#9A9488", lineHeight: 1.6, marginBottom: 24 }}>
            Once you confirm your email and sign in, we'll ask for your ZIP to find your representatives.
          </div>
          <button onClick={onDismiss} style={{
            ...PRIMARY, fontSize: 13,
            padding: "11px 24px", width: "100%",
          }}>OK, GOT IT</button>
        </>)}

        {mode === "zip_prompt" && (
          <ZipPrompt
            context="signup"
            onComplete={() => onDismiss()}
            onDismiss={() => onDismiss()}
          />
        )}

        {mode === "forgot" && (
          <form onSubmit={handleForgot} noValidate>
            <div style={{ fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 20, letterSpacing: "0.05em", color: C.parchment, marginBottom: 20 }}>
              Reset your password
            </div>
            <input
              type="email"
              name="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Your email address"
              value={forgotEmail}
              onChange={e => { setForgotEmail(e.target.value); setError(null); }}
              style={inputStyle}
            />
            {error && <div style={{ fontFamily: "var(--tl-sans)", fontSize: 11, color: C.red, marginBottom: 10 }}>{error}</div>}
            <button type="submit" disabled={loading} style={{
              ...PRIMARY, fontSize: 14,
              background: loading ? C.goldDim : C.gold,
              padding: "13px 0", width: "100%",
              cursor: loading ? "default" : "pointer",
              marginBottom: 12, touchAction: "manipulation",
            }}>{loading ? "SENDING…" : "SEND RESET LINK →"}</button>
            <button type="button" onClick={() => switchMode("signin")} style={{
              fontFamily: "var(--tl-sans)", fontSize: 11, color: C.parchmentDim,
              background: "none", border: "none", textDecoration: "underline", cursor: "pointer",
            }}>← Back to sign in</button>
          </form>
        )}

        {mode === "forgot_sent" && (<>
          <svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke="#c9a84c" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 16 }}>
            <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
            <polyline points="22,6 12,13 2,6"/>
          </svg>
          <div style={{ fontFamily: "var(--tl-sans)", fontSize: 15, color: C.parchmentDim, lineHeight: 1.7, marginBottom: 24 }}>
            We sent a reset link to{" "}
            <strong style={{ color: C.parchment }}>{forgotEmail}</strong>.
            Click it to set a new password.
          </div>
          <button onClick={onDismiss} style={{
            ...PRIMARY, fontSize: 13,
            padding: "11px 24px", width: "100%",
          }}>GOT IT</button>
        </>)}
      </div>
    </div>
  );
}
