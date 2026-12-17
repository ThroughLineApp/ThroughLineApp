import "@/styles/globals.css";
import { useEffect, useRef } from "react";
import { useRouter } from "next/router";
import { Inter, IBM_Plex_Mono } from "next/font/google";
import { AuthProvider, useAuth } from "../lib/auth";
import AuthModal from "../components/AuthModal";
import SeoHead, { ROUTE_SEO } from "../components/SeoHead";
import SiteFooter from "../components/SiteFooter";
import { shouldOpenAuthFromQuery, stripAuthQuery } from "../lib/authFlow";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-mono",
});

function GlobalModals() {
  const router = useRouter();
  const {
    user,
    loading,
    showAuthModal,
    setShowAuthModal,
    authMessage,
    setAuthMessage,
    authMode,
    setAuthMode,
  } = useAuth();
  const handled = useRef("");

  useEffect(() => {
    if (!router.isReady || loading) return;
    const decision = shouldOpenAuthFromQuery({
      query: router.query,
      signedIn: Boolean(user),
    });
    if (!decision.strip) return;

    const signature = `${decision.mode}:${router.asPath}`;
    if (handled.current === signature) return;
    handled.current = signature;

    const nextQuery = stripAuthQuery(router.query);
    router.replace(
      { pathname: router.pathname, query: nextQuery },
      undefined,
      { shallow: true }
    );

    if (!decision.open) return;
    setAuthMessage(null);
    setAuthMode(decision.mode);
    setShowAuthModal(true);
  }, [router, loading, user, setAuthMessage, setAuthMode, setShowAuthModal]);

  if (!showAuthModal) return null;

  return (
    <AuthModal
      key={authMode}
      message={authMessage}
      initialMode={authMode}
      onDismiss={() => {
        setShowAuthModal(false);
        setAuthMessage(null);
        setAuthMode("signin");
      }}
    />
  );
}

function AppSeo() {
  const router = useRouter();
  const known = Boolean(ROUTE_SEO[router.pathname]);
  return (
    <SeoHead
      titleTag={known}
      descriptionTag={known}
    />
  );
}

export default function App({ Component, pageProps }) {
  return (
    <AuthProvider>
      <div className={`${inter.variable} ${plexMono.variable} ${inter.className}`}>
      <style>{`
        :root {
          --tl-sans: ${inter.style.fontFamily}, Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          --tl-mono: ${plexMono.style.fontFamily}, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        }
        * { box-sizing: border-box; }
        body { margin: 0; }
        ::-webkit-scrollbar { display: none; }
        * { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
      <AppSeo />
      <GlobalModals />
      <Component {...pageProps} />
      <SiteFooter />
      </div>
    </AuthProvider>
  );
}
