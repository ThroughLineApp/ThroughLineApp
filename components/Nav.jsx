import { useState, useEffect } from "react";
import { useRouter } from "next/router";
import { useAuth } from "../lib/auth";
import supabase from "../lib/supabase";
import { PRIMARY } from "../lib/buttons";
import { groundlineHref } from "../lib/groundline";

// Federal money-and-voting mission only. Quiz is the optional fast path
// for views; the feed still works without it.
const NAV_LINKS = [
  { label: "Feed", href: "/" },
  { label: "Explore", href: "/explore" },
  { label: "Quiz", href: "/quiz" },
];

const BOTTOM_NAV = [
  { label: "Feed", href: "/" },
  { label: "Explore", href: "/explore" },
  { label: "Quiz", href: "/quiz" },
  { label: "Profile", href: "/profile" },
];

function isActivePath(pathname, href) {
  if (href === "/") return pathname === "/" || pathname === "/feed";
  if (href === "/explore") {
    return pathname === "/explore" || pathname.startsWith("/politician") || pathname.startsWith("/media") || pathname.startsWith("/commentators");
  }
  return pathname === href;
}

export default function Nav() {
  const router  = useRouter();
  const { user, profile, openAuthModal } = useAuth();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth <= 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  useEffect(() => {
    const handleRouteChange = () => setDrawerOpen(false);
    router.events.on("routeChangeStart", handleRouteChange);
    return () => router.events.off("routeChangeStart", handleRouteChange);
  }, [router.events]);

  const navigate = (href) => {
    setDrawerOpen(false);
    router.push(href);
  };

  const handleSignOut = async () => {
    setDrawerOpen(false);
    await supabase.auth.signOut();
    router.push("/");
  };

  const openAuth = () => {
    setDrawerOpen(false);
    openAuthModal("signin");
  };

  const username = profile?.username || user?.user_metadata?.username || null;

  const linkStyle = (href) => ({
    fontFamily: "var(--tl-sans)",
    fontSize: 14,
    color: isActivePath(router.pathname, href) ? "#C9A84C" : "#F0ECE4",
    background: "none",
    border: "none",
    cursor: "pointer",
    borderBottom: isActivePath(router.pathname, href) ? "1.5px solid #C9A84C" : "1.5px solid transparent",
    paddingBottom: 2,
  });

  const DesktopNav = (
    <nav style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "16px 32px",
      borderBottom: "0.5px solid rgba(201,168,76,0.15)",
      position: "sticky", top: 0, zIndex: 400, background: "#0a0b0d",
    }}>
      <button onClick={() => router.push("/")} style={{
        fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13, letterSpacing: "0.25em",
        color: "#C9A84C", background: "none", border: "none", cursor: "pointer",
      }}>THROUGHLINE</button>

      <div style={{ display: "flex", gap: 28, alignItems: "center" }}>
        {NAV_LINKS.map(({ label, href }) => (
          <button key={href} onClick={() => router.push(href)} style={linkStyle(href)}>
            {label}
          </button>
        ))}
        <a
          href={groundlineHref()}
          style={{
            ...linkStyle("/groundline"),
            textDecoration: "none",
          }}
        >
          Groundline
        </a>
      </div>

      <div style={{ display: "flex", gap: 16, alignItems: "center" }}>
        {user ? (
          <>
            <button onClick={() => router.push("/profile")} style={linkStyle("/profile")}>
              Profile
            </button>
            <button onClick={handleSignOut} style={{
              fontFamily: "var(--tl-sans)", fontSize: 12, color: "#9A9488",
              background: "none", border: "none", cursor: "pointer",
            }}>Sign Out</button>
          </>
        ) : (
          <button onClick={openAuth} style={{
            ...PRIMARY, fontSize: 12, padding: "8px 18px",
            touchAction: "manipulation",
          }}>SIGN IN</button>
        )}
      </div>
    </nav>
  );

  const MobileBar = (
    <nav style={{
      display: "flex", justifyContent: "space-between", alignItems: "center",
      padding: "14px 20px",
      borderBottom: "0.5px solid rgba(201,168,76,0.15)",
      position: "sticky", top: 0, zIndex: 400, background: "#0a0b0d",
    }}>
      <button onClick={() => router.push("/")} style={{
        fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13, letterSpacing: "0.25em",
        color: "#C9A84C", background: "none", border: "none", cursor: "pointer",
      }}>THROUGHLINE</button>

      <button
        onClick={() => setDrawerOpen(true)}
        aria-label="Open menu"
        style={{
          display: "flex", flexDirection: "column", justifyContent: "center",
          alignItems: "center", gap: 5,
          width: 44, height: 44,
          background: "none", border: "none", cursor: "pointer",
          touchAction: "manipulation",
        }}
      >
        <span style={{ display: "block", width: 22, height: 2, background: "#C9A84C", borderRadius: 1 }} />
        <span style={{ display: "block", width: 22, height: 2, background: "#C9A84C", borderRadius: 1 }} />
        <span style={{ display: "block", width: 22, height: 2, background: "#C9A84C", borderRadius: 1 }} />
      </button>
    </nav>
  );

  const drawerLinks = [
    ...NAV_LINKS,
    { label: "Profile", href: "/profile" },
  ];

  const Drawer = (
    <>
      <div
        onClick={() => setDrawerOpen(false)}
        style={{
          position: "fixed", inset: 0,
          background: "rgba(0,0,0,0.6)",
          zIndex: 450,
          opacity: drawerOpen ? 1 : 0,
          pointerEvents: drawerOpen ? "auto" : "none",
          transition: "opacity 300ms ease",
        }}
      />

      <div style={{
        position: "fixed", top: 0, right: 0,
        height: "100vh", width: 280,
        background: "#111318",
        borderLeft: "0.5px solid rgba(255,255,255,0.08)",
        // Above the sticky bar (z-index 400) so the close control receives taps.
        zIndex: 460,
        transform: drawerOpen ? "translateX(0)" : "translateX(100%)",
        transition: "transform 300ms ease",
        display: "flex", flexDirection: "column",
        overflowY: "auto",
      }}>
        <div style={{ display: "flex", justifyContent: "flex-end", padding: "16px 20px 0" }}>
          <button
            onClick={() => setDrawerOpen(false)}
            aria-label="Close menu"
            style={{
              fontSize: 24, color: "#C9A84C",
              background: "none", border: "none", cursor: "pointer",
              width: 44, height: 44,
              display: "flex", alignItems: "center", justifyContent: "center",
              touchAction: "manipulation",
            }}
          >✕</button>
        </div>

        <div style={{
          fontFamily: "var(--tl-sans)", fontWeight: 700, fontSize: 13,
          letterSpacing: "0.2em", color: "#C9A84C",
          marginTop: 8, padding: "0 24px",
        }}>THROUGHLINE</div>

        <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", margin: "16px 24px" }} />

        {user ? (
          <>
            <div style={{
              fontFamily: "var(--tl-sans)", fontSize: 12,
              fontStyle: "italic", color: "#9A9488",
              padding: "0 24px 4px",
            }}>
              Signed in as {username ? `@${username}` : user.email}
            </div>
            <button
              onClick={handleSignOut}
              style={{
                display: "block", width: "100%",
                padding: "10px 24px",
                fontFamily: "var(--tl-sans)", fontSize: 15,
                color: "#9A9488",
                background: "none", border: "none",
                borderLeft: "3px solid transparent",
                textAlign: "left", cursor: "pointer",
                touchAction: "manipulation",
              }}
            >Sign Out</button>
            <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", margin: "8px 24px 8px" }} />
          </>
        ) : (
          <>
            <button
              onClick={openAuth}
              style={{
                ...PRIMARY,
                display: "block", width: "100%",
                padding: "12px 24px",
                fontSize: 14,
                borderLeft: "3px solid transparent",
                textAlign: "left",
                touchAction: "manipulation",
              }}
            >SIGN IN →</button>
            <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", margin: "8px 24px 8px" }} />
          </>
        )}

        {drawerLinks.map(({ label, href }) => (
          <button
            key={href}
            onClick={() => navigate(href)}
            style={{
              display: "block", width: "100%",
              padding: "14px 24px",
              fontFamily: "var(--tl-sans)", fontSize: 15,
              color: isActivePath(router.pathname, href) ? "#C9A84C" : "#F0ECE4",
              background: isActivePath(router.pathname, href) ? "rgba(201,168,76,0.06)" : "none",
              border: "none",
              borderLeft: isActivePath(router.pathname, href) ? "3px solid #C9A84C" : "3px solid transparent",
              textAlign: "left", cursor: "pointer",
              touchAction: "manipulation",
            }}
          >{label}</button>
        ))}
        <a
          href={groundlineHref()}
          style={{
            display: "block", width: "100%",
            padding: "14px 24px",
            fontFamily: "var(--tl-sans)", fontSize: 15,
            color: "#F0ECE4",
            background: "none",
            borderLeft: "3px solid transparent",
            textAlign: "left",
            textDecoration: "none",
            boxSizing: "border-box",
            touchAction: "manipulation",
          }}
        >Groundline</a>
      </div>
    </>
  );

  const MobileBottomNav = (
    <nav style={{
      position: "fixed", bottom: 0, left: 0, right: 0,
      height: 56, zIndex: 190,
      background: "#0a0b0d",
      borderTop: "0.5px solid rgba(201,168,76,0.15)",
      display: "flex", alignItems: "stretch",
    }}>
      {BOTTOM_NAV.map(({ label, href }) => {
        const active = isActivePath(router.pathname, href);
        const stroke = active ? "#C9A84C" : "#a89d88";
        return (
          <button
            key={href}
            onClick={() => navigate(href)}
            style={{
              flex: 1, display: "flex", flexDirection: "column",
              alignItems: "center", justifyContent: "center", gap: 3,
              background: "none", border: "none", cursor: "pointer",
              touchAction: "manipulation",
            }}
          >
            {label === "Feed" ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 5h16M4 12h16M4 19h10" />
              </svg>
            ) : label === "Explore" ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            ) : label === "Quiz" ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 11l3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
            ) : (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={stroke} strokeWidth="1.8" strokeLinecap="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c0-4 3.58-7 8-7s8 3 8 7" />
              </svg>
            )}
            <span style={{
              fontFamily: "var(--tl-sans)",
              fontSize: 10,
              color: active ? "#C9A84C" : "#a89d88",
              letterSpacing: "0.02em",
            }}>{label}</span>
          </button>
        );
      })}
    </nav>
  );

  return (
    <>
      {isMobile ? MobileBar : DesktopNav}
      {isMobile && Drawer}
      {isMobile && MobileBottomNav}
    </>
  );
}
