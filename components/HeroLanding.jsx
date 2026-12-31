import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { resolveHeroSearch } from "../lib/heroSearch";
import GroundlineCta from "./GroundlineCta";

const GOLD = "#d4af37";
const BG = "#0a0a0a";
const LANDED_POSTER = "/images/hero-walkup-v10-poster.jpg";
const HERO_VIDEO = "/videos/hero-walkup-v10.mp4";
const HERO_WEBP = "/videos/hero-walkup-v10.webp";
const VIDEO_SAFETY_MS = 3500;
const WEBP_LAND_MS = 3350;

function armMutedInlineVideo(video) {
  if (!video) return;
  video.muted = true;
  video.defaultMuted = true;
  video.setAttribute("muted", "");
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
}

export default function HeroLanding({ onZipSubmit }) {
  const router = useRouter();
  const videoRef = useRef(null);
  const imgRef = useRef(null);
  const landTimerRef = useRef(null);
  const [query, setQuery] = useState("");
  const [reduceMotion, setReduceMotion] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [landed, setLanded] = useState(false);
  const [useWebpFallback, setUseWebpFallback] = useState(false);

  const showLanded = landed || reduceMotion;

  const clearLandTimer = () => {
    if (landTimerRef.current) {
      clearTimeout(landTimerRef.current);
      landTimerRef.current = null;
    }
  };

  const landNow = () => {
    clearLandTimer();
    setLanded(true);
  };

  const scheduleLand = (delayMs) => {
    if (landTimerRef.current) return;
    landTimerRef.current = setTimeout(() => {
      setLanded(true);
      landTimerRef.current = null;
    }, delayMs);
  };

  const startMutedPlayback = useCallback((video) => {
    if (!video || video.ended) return;
    armMutedInlineVideo(video);
    const playback = video.play();
    if (playback && typeof playback.catch === "function") {
      playback.catch(() => {
        setUseWebpFallback(true);
      });
    }
  }, []);

  const setVideoNode = useCallback((node) => {
    videoRef.current = node;
    if (node) startMutedPlayback(node);
  }, [startMutedPlayback]);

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
      clearLandTimer();
      setLanded(true);
      const video = videoRef.current;
      if (video) video.pause();
      return undefined;
    }

    setLanded(false);

    if (useWebpFallback) {
      const img = imgRef.current;
      if (img?.complete && img.naturalWidth > 0) {
        scheduleLand(WEBP_LAND_MS);
      }
      return () => {
        clearLandTimer();
      };
    }

    startMutedPlayback(videoRef.current);
    scheduleLand(VIDEO_SAFETY_MS);

    return () => {
      clearLandTimer();
    };
  }, [reduceMotion, useWebpFallback, startMutedPlayback]);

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

  const mediaFit = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    objectPosition: isMobile ? "center center" : "center 18%",
    display: "block",
  };

  return (
    <section
      aria-label="Throughline hero"
      className={`tl-hero${showLanded ? " tl-hero-landed" : " tl-hero-playing"}`}
      style={{
        position: "relative",
        background: BG,
        overflow: "hidden",
        color: "#f4efe4",
      }}
    >
      <style>{`
        .tl-hero-search:focus { outline: 2px solid ${GOLD}; outline-offset: 2px; }
        .tl-hero-link:hover { color: ${GOLD} !important; }
        .tl-hero-copy {
          transition: opacity 0.55s ease, transform 0.55s ease, filter 0.55s ease;
        }
        .tl-hero-playing .tl-hero-copy {
          opacity: 0.42;
          transform: translateY(8px);
          filter: saturate(0.85);
        }
        .tl-hero-landed .tl-hero-copy {
          opacity: 1;
          transform: translateY(0);
          filter: none;
        }
        .tl-hero-search-card {
          transition: border-color 0.45s ease, box-shadow 0.45s ease, background 0.45s ease, transform 0.45s ease;
        }
        .tl-hero-playing .tl-hero-search-card {
          border-color: rgba(212,175,55,0.18);
          box-shadow: none;
          background: rgba(10,10,10,0.28);
        }
        .tl-hero-landed .tl-hero-search-card {
          border-color: rgba(212,175,55,0.72);
          box-shadow: 0 0 0 1px rgba(212,175,55,0.18), 0 18px 40px rgba(0,0,0,0.35);
          background: rgba(10,10,10,0.78);
          transform: translateY(0);
        }
        .tl-hero-media-frame,
        .tl-hero-media-frame img,
        .tl-hero-media-frame video {
          object-fit: cover;
          object-position: center 18%;
        }
        @media (prefers-reduced-motion: reduce) {
          .tl-hero-copy,
          .tl-hero-search-card {
            transition: none;
          }
          .tl-hero-playing .tl-hero-copy,
          .tl-hero-landed .tl-hero-copy {
            opacity: 1;
            transform: none;
            filter: none;
          }
        }
        .tl-hero {
          min-height: min(92vh, 820px);
          display: grid;
          grid-template-columns: minmax(320px, 46%) 1fr;
        }
        .tl-hero-overlay {
          padding: 48px 40px 48px 56px;
          order: 1;
        }
        .tl-hero-media {
          height: 100%;
          min-height: min(92vh, 820px);
          order: 2;
        }
        .tl-hero h1 { font-size: 48px; }
        .tl-hero-search-short { display: none; }
        .tl-hero-search-long { display: inline; }
        @media (max-width: 768px) {
          .tl-hero {
            min-height: auto;
            display: flex;
            flex-direction: column;
            grid-template-columns: none;
          }
          .tl-hero-overlay {
            padding: 28px 20px 32px !important;
            order: 2;
          }
          .tl-hero-media {
            height: 280px;
            min-height: 220px;
            order: 1;
          }
          .tl-hero h1 { font-size: 32px; }
          .tl-hero-search-short { display: inline; }
          .tl-hero-search-long { display: none; }
          .tl-hero-media-frame,
          .tl-hero-media-frame img,
          .tl-hero-media-frame video {
            object-position: center center;
          }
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
          background: BG,
        }}
      >
        <div className="tl-hero-copy" style={{ width: "100%", maxWidth: 560 }}>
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
              fontSize: 48,
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              color: "#f7f1e4",
              marginBottom: 22,
            }}
          >
            Every vote has a price. We show you the receipt.
          </h1>

          <form
            className="tl-hero-search-card"
            onSubmit={submitSearch}
            style={{
              display: "flex",
              gap: 8,
              marginBottom: 16,
              padding: 10,
              border: "1px solid rgba(212,175,55,0.45)",
              borderRadius: 10,
            }}
          >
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
              <span className="tl-hero-search-short">Search</span>
              <span className="tl-hero-search-long">Search your politician</span>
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

          <div style={{ marginTop: 18 }}>
            <GroundlineCta />
          </div>
        </div>
      </div>

      <div
        className="tl-hero-media tl-hero-media-frame"
        style={{
          position: "relative",
          width: "100%",
        }}
      >
        {reduceMotion ? (
          <img
            className="object-cover object-center"
            src={LANDED_POSTER}
            alt="A speaker at a podium in a jacket covered with donor patches, with press microphones aimed at the chest"
            style={mediaFit}
          />
        ) : useWebpFallback ? (
          <img
            ref={imgRef}
            className="object-cover object-center"
            src={HERO_WEBP}
            alt="A speaker walks up to a podium and turns to face the press in a jacket covered with donor patches"
            fetchPriority="high"
            decoding="sync"
            loading="eager"
            onLoad={() => scheduleLand(WEBP_LAND_MS)}
            style={mediaFit}
          />
        ) : (
          <video
            ref={setVideoNode}
            className="object-cover object-center"
            autoPlay
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            disableRemotePlayback
            controls={false}
            onEnded={landNow}
            style={mediaFit}
          >
            <source src={HERO_VIDEO} type="video/mp4" />
          </video>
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
    </section>
  );
}
