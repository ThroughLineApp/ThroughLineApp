import { useRouter } from "next/router";
import Nav from "../Nav";
import SeoHead from "../SeoHead";
import MediaPortrait from "./MediaPortrait";
import { FundingIndicators, MediaBadge } from "./MediaBadges";
import ReceiptList from "./ReceiptList";
import PillarThumbprint from "./PillarThumbprint";
import { mediaStyle, personHref, showHref } from "../../lib/mediaCatalog";

export default function ProfileShell({
  kind,
  title,
  subtitle,
  category,
  photoUrl,
  imageCredit,
  imageSourceUrl,
  initials,
  imageKind,
  assessment,
  bio,
  links,
  fundingSummary,
  parentOrModel,
  receipts,
  pillars,
  pillarNote,
  hosts,
  hostAssessments,
  shows,
  missing,
}) {
  const router = useRouter();
  const style = mediaStyle(category);
  const fundingReceipts = (receipts || []).filter((row) => row.kind === "funding");
  const assessed = Boolean(assessment);
  const listedModel = String(parentOrModel || "").trim();
  const listedModelSentence = listedModel
    ? (/[.!?]$/.test(listedModel) ? listedModel : `${listedModel}.`)
    : "Not listed.";

  if (missing) {
    return (
      <div style={{ minHeight: "100vh", background: "#0a0b0d", color: "#e8dfc8", paddingBottom: 80 }}>
        <SeoHead title="Media profile · Throughline" description="Commentator and show profiles on Throughline." />
        <Nav />
        <div style={{ padding: 40, textAlign: "center" }}>This media profile is not in the directory.</div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0a0b0d", color: "#e8dfc8", paddingBottom: 88 }}>
      <SeoHead title={`${title} · Throughline`} description={bio || `${title} funding and ownership on Throughline.`} />
      <Nav />
      <div style={{ maxWidth: 760, margin: "0 auto", padding: 16 }}>
        <button
          type="button"
          onClick={() => router.push("/explore?section=media")}
          style={{ background: "none", border: "none", color: "#c9a84c", cursor: "pointer", fontFamily: "var(--tl-sans)", marginBottom: 12 }}
        >
          ← Back to Media
        </button>

        <article style={{ borderRadius: 16, overflow: "hidden", border: `1px solid ${style.border}`, background: "#11131a" }}>
          <div style={{ position: "relative" }}>
            {assessed ? (
              <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 6, display: "flex", zIndex: 2 }}>
                <div style={{ flex: 1, background: assessment.transparency_level === "low" ? "#16a34a" : assessment.transparency_level === "mid" ? "#d97706" : "#dc2626" }} />
                <div style={{ flex: 1, background: assessment.influence_level === "low" ? "#16a34a" : assessment.influence_level === "mid" ? "#d97706" : "#dc2626" }} />
              </div>
            ) : null}
            <MediaPortrait
              src={photoUrl}
              alt={title}
              initials={initials}
              category={category}
              height={kind === "person" ? 460 : 280}
              contain={kind === "person" || imageKind === "logo"}
              containBackground={kind === "person" ? "#161922" : "#ffffff"}
              credit={imageCredit}
            />
            <div style={{ position: "absolute", top: 18, right: 14 }}>
              <MediaBadge category={category} solid />
            </div>
            {kind === "show" ? (
              <div style={{ position: "absolute", top: 18, left: 14, padding: "3px 9px", borderRadius: 999, fontSize: 11, fontWeight: 700, color: "#fff", background: "rgba(10,12,16,0.72)" }}>
                SHOW
              </div>
            ) : null}
          </div>

          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <h1 style={{ fontFamily: "var(--tl-sans)", fontSize: 28, lineHeight: 1.15 }}>{title}</h1>
              <div style={{ color: "#a89d88", marginTop: 4 }}>{subtitle}</div>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              <MediaBadge category={category} />
              <FundingIndicators assessment={assessment} />
            </div>

            {!assessed ? (
              <div style={{ padding: 12, borderRadius: 10, background: "rgba(168,157,136,0.08)", border: "1px solid rgba(168,157,136,0.25)", color: "#e8dfc8", lineHeight: 1.45 }}>
                Not yet assessed. Throughline has not published a sourced funding or pillar review for this {kind === "show" ? "show" : "person"}.
              </div>
            ) : null}

            <p style={{ margin: 0, lineHeight: 1.5, fontSize: 15 }}>{bio}</p>

            {(links || []).length ? (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {links.map((link) => (
                  <a
                    key={link.url}
                    href={link.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ fontSize: 12, fontWeight: 600, padding: "5px 9px", borderRadius: 6, textDecoration: "none", color: "#c9a84c", background: "#0a0b0d", border: "1px solid rgba(201,168,76,0.2)" }}
                  >
                    {link.label} ↗
                  </a>
                ))}
              </div>
            ) : null}

            <section style={{ padding: 12, borderRadius: 10, background: "#0a0b0d", border: "1px solid rgba(255,255,255,0.06)" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.06em", color: "#a89d88", marginBottom: 6 }}>
                FUNDING & OWNERSHIP{parentOrModel ? ` · ${parentOrModel}` : ""}
              </div>
              {assessed ? (
                <>
                  <div style={{ fontSize: 14, lineHeight: 1.45, marginBottom: 10 }}>{fundingSummary}</div>
                  <ReceiptList receipts={fundingReceipts} />
                </>
              ) : (
                <div style={{ fontSize: 14, color: "#a89d88", lineHeight: 1.45 }}>
                  Listed outlet or funding model: {listedModelSentence} A sourced funding assessment has not been published.
                </div>
              )}
            </section>
          </div>
        </article>

        {kind === "show" ? (
          <section style={{ marginTop: 16, marginLeft: 12, paddingLeft: 14, borderLeft: `2px solid ${style.color}` }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", color: style.color, marginBottom: 8 }}>
              HOSTS ON THIS SHOW — CLICK TO OPEN PROFILE
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {(hosts || []).map((host) => (
                <button
                  key={host.id}
                  type="button"
                  onClick={() => router.push(personHref(host.slug))}
                  style={{ display: "flex", gap: 10, alignItems: "center", textAlign: "left", padding: 8, borderRadius: 10, border: "1px solid rgba(255,255,255,0.08)", background: "#11131a", color: "#e8dfc8", cursor: "pointer" }}
                >
                  <div style={{ width: 44, height: 44, minWidth: 44, flexShrink: 0, borderRadius: 999, overflow: "hidden" }}>
                    <MediaPortrait src={host.photo_url} alt={host.name} initials={host.initials} category={host.media_category} height={44} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700 }}>{host.name} →</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                      <FundingIndicators assessment={host.assessment_status === "assessed" ? hostAssessments?.[host.id] : null} />
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {kind === "person" && (shows || []).length ? (
          <section style={{ marginTop: 16 }}>
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.06em", color: "#a89d88", marginBottom: 8 }}>SHOWS</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {shows.map((show) => (
                <button
                  key={show.id}
                  type="button"
                  onClick={() => router.push(showHref(show.slug))}
                  style={{ padding: "8px 12px", borderRadius: 8, border: "1px solid rgba(201,168,76,0.25)", background: "#11131a", color: "#e8dfc8", cursor: "pointer" }}
                >
                  {show.name} →
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {imageCredit ? (
          <p style={{ marginTop: 14, fontSize: 11, color: "#a89d88", lineHeight: 1.4 }}>
            Image: {imageSourceUrl ? <a href={imageSourceUrl} target="_blank" rel="noreferrer" style={{ color: "#a89d88" }}>{imageCredit}</a> : imageCredit}
          </p>
        ) : null}

        <PillarThumbprint
          pillars={pillars}
          receipts={receipts}
          note={pillarNote}
          unassessed={!assessed && kind === "person"}
        />
      </div>
    </div>
  );
}
