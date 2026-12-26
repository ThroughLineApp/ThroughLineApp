import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { loadMediaDirectory } from "../../lib/mediaQueries";
import { formatMediaPersonSubtitle, matchesMediaSearch, mediaStyle, personHref, showHref } from "../../lib/mediaCatalog";
import MediaPortrait from "./MediaPortrait";
import { FundingIndicators, MediaBadge } from "./MediaBadges";

const C = {
  bg: "#0a0b0d",
  card: "#11131a",
  gold: "#c9a84c",
  parchment: "#e8dfc8",
  parchmentDim: "#a89d88",
  border: "rgba(201,168,76,0.15)",
};

function Pill({ label, active, onClick, color }) {
  const accent = color || C.gold;
  return (
    <button
      type="button"
      className="tl-filter-chip"
      onClick={onClick}
      style={{
        fontFamily: "var(--tl-sans)",
        fontSize: 12,
        letterSpacing: "0.08em",
        padding: "5px 14px",
        borderRadius: 20,
        cursor: "pointer",
        whiteSpace: "nowrap",
        flexShrink: 0,
        background: active ? accent : "transparent",
        border: `1px solid ${accent}`,
        color: active ? "#0a0b0d" : accent,
      }}
    >
      {label}
    </button>
  );
}

function ShowCard({ show, hosts, assessments, router }) {
  const style = mediaStyle(show.media_category);
  const assessment = assessments[`show:${show.id}`];
  return (
    <div style={{ display: "flex", flexDirection: "column" }}>
      <button
        type="button"
        onClick={() => router.push(showHref(show.slug))}
        style={{
          display: "flex",
          flexDirection: "column",
          textAlign: "left",
          borderRadius: 14,
          overflow: "hidden",
          border: `1px solid ${style.border}`,
          background: C.card,
          padding: 0,
          cursor: "pointer",
          color: "inherit",
        }}
      >
        <div style={{ position: "relative" }}>
          {assessment ? (
            <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, display: "flex", zIndex: 2 }}>
              <div style={{ flex: 1, background: assessment.transparency_level === "low" ? "#16a34a" : assessment.transparency_level === "mid" ? "#d97706" : "#dc2626" }} />
              <div style={{ flex: 1, background: assessment.influence_level === "low" ? "#16a34a" : assessment.influence_level === "mid" ? "#d97706" : "#dc2626" }} />
            </div>
          ) : null}
          <MediaPortrait
            src={show.photo_url}
            alt={show.name}
            initials={show.monogram}
            category={show.media_category}
            height={180}
            contain
            credit={show.image_credit}
          />
          <div style={{ position: "absolute", top: 16, right: 12 }}>
            <MediaBadge category={show.media_category} solid />
          </div>
          <div style={{ position: "absolute", top: 16, left: 12, padding: "3px 9px", borderRadius: 999, fontSize: 11, fontWeight: 700, color: "#fff", background: "rgba(10,12,16,0.72)", border: "1px solid rgba(255,255,255,0.25)" }}>
            SHOW
          </div>
        </div>
        <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, color: C.parchment }}>{show.name}</div>
            <div style={{ fontSize: 12, color: C.parchmentDim, marginTop: 2 }}>{show.network_or_outlet}</div>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <MediaBadge category={show.media_category} />
            <FundingIndicators assessment={assessment} />
          </div>
          <div style={{ fontSize: 13, lineHeight: 1.45, color: C.parchment }}>{show.bio}</div>
        </div>
      </button>

      <div style={{ marginLeft: 18, paddingLeft: 14, borderLeft: `2px solid ${style.color}`, paddingTop: 10, display: "flex", flexDirection: "column", gap: 7 }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.04em", color: style.color }}>
          {hosts.length > 1 ? `HOSTS ON THIS SHOW (${hosts.length}) — CLICK TO OPEN PROFILE` : "HOST — CLICK TO OPEN PROFILE"}
        </div>
        {hosts.map((host) => {
          const hostAssessment = host.assessment_status === "assessed" ? assessments[`person:${host.id}`] : null;
          return (
            <button
              key={host.id}
              type="button"
              onClick={() => router.push(personHref(host.slug))}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                width: "100%",
                textAlign: "left",
                padding: "7px 9px",
                borderRadius: 10,
                cursor: "pointer",
                border: "1px solid rgba(255,255,255,0.08)",
                background: C.card,
                color: C.parchment,
              }}
            >
              <div style={{ width: 42, height: 42, minWidth: 42, borderRadius: 999, overflow: "hidden", flexShrink: 0 }}>
                <MediaPortrait src={host.photo_url} alt={host.name} initials={host.initials} category={host.media_category} height={42} />
              </div>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{host.name} →</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                  <FundingIndicators assessment={hostAssessment} />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PersonCard({ person, assessment, router }) {
  const style = mediaStyle(person.media_category);
  return (
    <button
      type="button"
      onClick={() => router.push(personHref(person.slug))}
      style={{
        display: "flex",
        flexDirection: "column",
        textAlign: "left",
        borderRadius: 14,
        overflow: "hidden",
        border: `1px solid ${style.border}`,
        background: C.card,
        padding: 0,
        cursor: "pointer",
        color: "inherit",
        width: "100%",
      }}
    >
      <div style={{ position: "relative" }}>
        {assessment ? (
          <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, display: "flex", zIndex: 2 }}>
            <div style={{ flex: 1, background: assessment.transparency_level === "low" ? "#16a34a" : assessment.transparency_level === "mid" ? "#d97706" : "#dc2626" }} />
            <div style={{ flex: 1, background: assessment.influence_level === "low" ? "#16a34a" : assessment.influence_level === "mid" ? "#d97706" : "#dc2626" }} />
          </div>
        ) : null}
        <MediaPortrait src={person.photo_url} alt={person.name} initials={person.initials} category={person.media_category} height={280} contain containBackground="#161922" credit={person.image_credit} />
        <div style={{ position: "absolute", top: 16, right: 12 }}>
          <MediaBadge category={person.media_category} solid />
        </div>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top, rgba(10,12,16,0.88) 0%, rgba(10,12,16,0.2) 50%, rgba(10,12,16,0) 100%)", display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: "12px 14px" }}>
          <div style={{ fontSize: 18, fontWeight: 700, color: "#fff" }}>{person.name}</div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.86)" }}>{formatMediaPersonSubtitle(person.network_or_outlet, person.show_name)}</div>
        </div>
      </div>
      <div style={{ padding: "12px 14px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          <MediaBadge category={person.media_category} />
          <FundingIndicators assessment={assessment} />
        </div>
        <div style={{ fontSize: 13, lineHeight: 1.45, color: C.parchment }}>{person.bio}</div>
      </div>
    </button>
  );
}

export default function MediaExplore() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [directory, setDirectory] = useState({ people: [], shows: [], memberships: [], assessments: {} });
  const [browse, setBrowse] = useState("shows");
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (!router.isReady) return;
    const q = router.query.q;
    setSearch(Array.isArray(q) ? q[0] || "" : q || "");
    if (router.query.browse === "people") setBrowse("people");
  }, [router.isReady, router.query.q, router.query.browse]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    loadMediaDirectory()
      .then((data) => {
        if (!cancelled) {
          setDirectory(data);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || "Could not load media.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const peopleById = useMemo(() => {
    const map = {};
    for (const person of directory.people) map[person.id] = person;
    return map;
  }, [directory.people]);

  const hostsByShow = useMemo(() => {
    const map = {};
    for (const row of directory.memberships) {
      if (!map[row.show_id]) map[row.show_id] = [];
      const person = peopleById[row.commentator_id];
      if (person) map[row.show_id].push({ ...person, _order: row.sort_order });
    }
    Object.values(map).forEach((list) => list.sort((a, b) => a._order - b._order));
    return map;
  }, [directory.memberships, peopleById]);

  const shows = directory.shows.filter((show) => {
    if (category !== "All" && show.media_category !== category) return false;
    const hosts = hostsByShow[show.id] || [];
    return matchesMediaSearch(search, [show.name, show.network_or_outlet, ...hosts.map((host) => host.name)]);
  });

  const people = directory.people.filter((person) => {
    if (category !== "All" && person.media_category !== category) return false;
    return matchesMediaSearch(search, [person.name, person.show_name, person.network_or_outlet]);
  });

  const independent = category === "Independent";
  const mainstream = category === "Mainstream";

  return (
    <div>
      <div style={{ position: "sticky", top: 0, zIndex: 100, background: C.bg, borderBottom: `1px solid ${C.border}`, padding: "12px 16px" }}>
        <input
          type="text"
          placeholder="Search by name or show..."
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          style={{ width: "100%", background: "#11131a", border: `1px solid ${C.border}`, borderRadius: 8, padding: "10px 14px", color: C.parchment, fontFamily: "var(--tl-sans)", fontSize: 14, outline: "none" }}
        />
        <div className="tl-filter-row" style={{ marginTop: 8 }}>
          <Pill label="Shows" active={browse === "shows"} onClick={() => setBrowse("shows")} />
          <Pill label="People" active={browse === "people"} onClick={() => setBrowse("people")} />
          <div style={{ width: 1, height: 20, background: C.border, flexShrink: 0 }} />
          <Pill label="All" active={category === "All"} onClick={() => setCategory("All")} />
          <Pill label="Independent" active={independent} onClick={() => setCategory("Independent")} color="#06b6d4" />
          <Pill label="Mainstream" active={mainstream} onClick={() => setCategory("Mainstream")} color="#8b5cf6" />
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 14 }}>
          <div style={{ fontSize: 12, color: C.parchmentDim, letterSpacing: "0.08em" }}>
            {browse === "shows" ? `${shows.length} SHOWS` : `${people.length} PEOPLE`}
          </div>
          <button
            type="button"
            onClick={() => router.push("/commentators/submit")}
            style={{ fontFamily: "var(--tl-sans)", fontSize: 12, letterSpacing: "0.08em", padding: "6px 12px", borderRadius: 6, cursor: "pointer", background: "transparent", border: `1px solid ${C.gold}`, color: C.gold }}
          >
            SUBMIT A COMMENTATOR
          </button>
        </div>

        {loading ? <div style={{ color: C.parchmentDim, padding: 40, textAlign: "center" }}>Loading media…</div> : null}
        {!loading && error ? <div style={{ color: C.parchment, padding: 40, textAlign: "center" }}>{error}</div> : null}

        {!loading && !error && browse === "shows" ? (
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, minmax(0, 1fr))", gap: 16 }}>
            {shows.map((show) => (
              <ShowCard
                key={show.id}
                show={show}
                hosts={hostsByShow[show.id] || []}
                assessments={directory.assessments}
                router={router}
              />
            ))}
          </div>
        ) : null}

        {!loading && !error && browse === "people" ? (
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, minmax(0, 1fr))", gap: 16 }}>
            {people.map((person) => (
              <PersonCard
                key={person.id}
                person={person}
                assessment={person.assessment_status === "assessed" ? directory.assessments[`person:${person.id}`] : null}
                router={router}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
