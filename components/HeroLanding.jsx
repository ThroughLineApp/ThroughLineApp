import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { resolveHeroSearch } from "../lib/heroSearch";

const GOLD = "#d4af37";
const BG = "#0a0a0a";

export default function HeroLanding({ onZipSubmit }) {
  const router = useRouter();
  const videoRef = useRef(null);
  const [query, setQuery] = useState("");
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [ended, setEnded] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [holdPoster, setHoldPoster] = useState(false);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mobile = window.matchMedia("(max-width: 768px)");
    const syncMotion = () => setReduceMotion(motion.matches);
    const syncMobile = () => setIsMobile(mobile.matches);
    syncMotion();
    syncMobile();
    motion.addEventListener("change", syncMotion);
    mobile.addEventListener("change", syncMobile);
    return () => {
      motion.removeEventListener("change", syncMotion);
      mobile.removeEventListener("change", syncMobile);
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      setPlaying(false);
      setEnded(true);
      setHoldPoster(true);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    const play = video.play();
    if (play && typeof play.catch === "function") {
      play.catch(() => setPlaying(false));
    }
  }, [reduceMotion]);

  const poster = isMobile ? "/images/hero-nascar-closeup.jpg" : "/images/hero-nascar-poster.jpg";

  const replay = () => {
    const video = videoRef.current;
    if (!video || reduceMotion) return;
    video.currentTime = 0;
    setEnded(false);
    setHoldPoster(false);
    const play = video.play();
    if (play && typeof play.catch === "function") {
      play.then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      setPlaying(true);
    }
  };

  const skip = () => {
    const video = videoRef.current;
    if (video) {
      video.pause();
      if (Number.isFinite(video.duration) && video.duration > 0) {
        video.currentTime = Math.max(0, video.duration - 0.05);
      }
    }
    setPlaying(false);
    setEnded(true);
    setHoldPoster(true);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    const decision = resolveHeroSearch(query);
    if (decision.type === "empty") return;
    if (decision.type === "zip") {
      onZipSubmit?.(decision.zip);
      return;
    }
    router.push(decision.href);
  };

  const scrollToFeed = (event) => {
    event.preventDefault();
    document.getElementById("receipt-feed")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      aria-label="Throughline hero"
      className="tl-hero"
      style={{
        position: "relative",
        minHeight: isMobile ? "auto" : "min(92vh, 820px)",
        background: BG,
        overflow: "hidden",
        color: "#f4efe4",
        display: isMobile ? "flex" : "grid",
        flexDirection: isMobile ? "column" : undefined,
        gridTemplateColumns: isMobile ? undefined : "minmax(320px, 46%) 1fr",
      }}
    >
      <style>{`
        .tl-hero-search:focus { outline: 2px solid ${GOLD}; outline-offset: 2px; }
        .tl-hero-link:hover { color: ${GOLD} !important; }
        @media (max-width: 768px) {
          .tl-hero-media { height: 52vw !important; min-height: 220px !important; max-height: 320px !important; }
          .tl-hero-overlay { position: relative !important; padding: 28px 20px 32px !important; background: ${BG} !important; }
          .tl-hero-scrim { display: none !important; }
        }
      `}</style>

      <div
        className="tl-hero-overlay"
        style={{
          position: "relative",
          zIndex: 2,
          display: "flex",
          alignItems: "center",
          padding: isMobile ? "28px 20px 32px" : "48px 40px 48px 56px",
          background: BG,
          order: isMobile ? 2 : 1,
        }}
      >
        <div style={{ width: "100%", maxWidth: 560 }}>
          <div
            style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 700,
              fontSize: 13,
              letterSpacing: "0.28em",
              color: GOLD,
              marginBottom: 16,
            }}
          >
            THROUGHLINE
          </div>
          <h1
            style={{
              fontFamily: "var(--tl-sans)",
              fontWeight: 800,
              fontSize: isMobile ? 32 : 48,
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              color: "#f7f1e4",
              marginBottom: 22,
            }}
          >
            Every vote has a price. We show you the receipt.
          </h1>

          <form onSubmit={submitSearch} style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            <label htmlFor="hero-search" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>
              Search your politician
            </label>
            <input
              id="hero-search"
              className="tl-hero-search"
              type="search"
              name="q"
              autoComplete="off"
              placeholder="Name or ZIP code"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              style={{
                flex: 1,
                minWidth: 0,
                background: "rgba(10,10,10,0.72)",
                border: `1px solid rgba(212,175,55,0.45)`,
                borderRadius: 6,
                padding: "14px 16px",
                color: "#f7f1e4",
                fontFamily: "var(--tl-sans)",
                fontSize: 16,
              }}
            />
            <button
              type="submit"
              style={{
                background: GOLD,
                color: BG,
                border: "none",
                borderRadius: 6,
                padding: "14px 18px",
                fontFamily: "var(--tl-sans)",
                fontWeight: 700,
                fontSize: 14,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              {isMobile ? "Search" : "Search your politician"}
            </button>
          </form>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 18, alignItems: "center" }}>
            <a
              className="tl-hero-link"
              href="#receipt-feed"
              onClick={scrollToFeed}
              style={{
                fontFamily: "var(--tl-sans)",
                fontSize: 15,
                color: "#f4efe4",
                textDecoration: "none",
              }}
            >
              See the receipts →
            </a>
            <a
              className="tl-hero-link"
              href="/explore"
              onClick={(e) => {
                e.preventDefault();
                router.push("/explore");
              }}
              style={{
                fontFamily: "var(--tl-sans)",
                fontSize: 15,
                color: "#cfc6b4",
                textDecoration: "none",
              }}
            >
              Browse politicians
            </a>
          </div>
        </div>
      </div>

      <div
        className="tl-hero-media"
        style={{
          position: "relative",
          width: "100%",
          height: isMobile ? 280 : "100%",
          minHeight: isMobile ? 220 : "min(92vh, 820px)",
          order: isMobile ? 1 : 2,
        }}
      >
        {reduceMotion || holdPoster ? (
          <img
            src={poster}
            alt="A speaker at a podium in a jacket covered with donor patches, with press microphones aimed at the chest"
            style={{
              width: "100%",
              height: "100%",
              objectFit: isMobile ? "cover" : "contain",
              objectPosition: isMobile ? "center 30%" : "center center",
              display: "block",
            }}
          />
        ) : null}
        {!reduceMotion && (
          <video
            ref={videoRef}
            src="/videos/hero-nascar.mp4"
            poster={poster}
            autoPlay
            muted
            playsInline
            preload="auto"
            onEnded={() => {
              setEnded(true);
              setPlaying(false);
              setHoldPoster(true);
            }}
            onPlay={() => setPlaying(true)}
            style={{
              width: "100%",
              height: "100%",
              objectFit: isMobile ? "cover" : "contain",
              objectPosition: isMobile ? "center 28%" : "center center",
              display: holdPoster ? "none" : "block",
              background: BG,
            }}
          />
        )}
        <div
          className="tl-hero-scrim"
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(90deg, rgba(10,10,10,0.35) 0%, rgba(10,10,10,0.08) 28%, transparent 55%)",
            pointerEvents: "none",
          }}
        />
      </div>

      {!reduceMotion && (
        <div
          style={{
            position: isMobile ? "absolute" : "absolute",
            top: isMobile ? 12 : "auto",
            bottom: isMobile ? "auto" : 20,
            right: 16,
            zIndex: 3,
            display: "flex",
            gap: 8,
          }}
        >
          <button
            type="button"
            onClick={replay}
            style={controlStyle}
          >
            Replay
          </button>
          <button
            type="button"
            onClick={skip}
            style={controlStyle}
            disabled={ended && !playing}
          >
            Skip
          </button>
        </div>
      )}
    </section>
  );
}

const controlStyle = {
  background: "rgba(10,10,10,0.62)",
  border: "1px solid rgba(212,175,55,0.4)",
  color: "#f4efe4",
  borderRadius: 999,
  padding: "6px 12px",
  fontFamily: "var(--tl-sans)",
  fontSize: 12,
  letterSpacing: "0.04em",
  cursor: "pointer",
};
