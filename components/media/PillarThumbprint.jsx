import { useMemo, useState } from "react";
import { PILLARS } from "../../lib/mediaCatalog";
import { poleLabels, shortFraming } from "../../lib/thumbprintFraming";
import ReceiptList from "./ReceiptList";

export default function PillarThumbprint({ pillars, receipts, note, unassessed }) {
  const [openPillar, setOpenPillar] = useState(null);
  const byPillar = useMemo(() => {
    const map = {};
    for (const row of pillars || []) map[row.pillar] = row;
    return map;
  }, [pillars]);
  const receiptsByPillar = useMemo(() => {
    const map = {};
    for (const row of receipts || []) {
      if (row.kind !== "pillar" || !row.pillar) continue;
      if (!map[row.pillar]) map[row.pillar] = [];
      map[row.pillar].push(row);
    }
    return map;
  }, [receipts]);

  const scored = PILLARS.filter((pillar) => byPillar[pillar.id]?.score != null).length;

  return (
    <section style={{ marginTop: 18, background: "#11131a", border: "1px solid rgba(201,168,76,0.15)", borderRadius: 14, padding: 16 }}>
      <div style={{ fontFamily: "var(--tl-sans)", fontSize: 16, fontWeight: 700, color: "#e8dfc8" }}>
        12-pillar thumbprint
      </div>
      <div style={{ fontSize: 13, color: "#a89d88", marginTop: 4, lineHeight: 1.45 }}>
        {unassessed
          ? "Not yet assessed. No pillar score is shown until a sourced review is complete."
          : scored === 1
            ? "1 of 12 pillars has a cited position. Open a scored pillar to see its sources."
            : `${scored} of 12 pillars have a cited position. Open a scored pillar to see its sources.`}
        {note ? ` ${note}` : ""}
      </div>

      <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 8 }}>
        {PILLARS.map((pillar) => {
          const row = byPillar[pillar.id];
          const score = row?.score;
          const poles = poleLabels(pillar.id);
          const sources = receiptsByPillar[pillar.id] || [];
          const open = openPillar === pillar.id;
          return (
            <div key={pillar.id} style={{ borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: 8 }}>
              <button
                type="button"
                onClick={() => setOpenPillar(open ? null : pillar.id)}
                style={{ width: "100%", background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                  <span style={{ fontSize: 13, color: "#e8dfc8", fontWeight: 600 }}>{pillar.name}</span>
                  <span style={{ fontSize: 12, color: "#a89d88" }}>
                    {unassessed || score == null ? (row?.note || "Not yet assessed") : `${score} · ${shortFraming(pillar.id, score)}`}
                  </span>
                </div>
                <div style={{ position: "relative", height: 8, borderRadius: 99, background: "#0a0b0d", marginTop: 6 }}>
                  <div style={{ position: "absolute", left: "50%", top: -2, width: 1, height: 12, background: "rgba(232,223,200,0.35)" }} />
                  {!unassessed && score != null ? (
                    <div style={{ position: "absolute", left: `calc(${score}% - 6px)`, top: -2, width: 12, height: 12, borderRadius: 99, background: "#c9a84c" }} />
                  ) : null}
                </div>
                <div style={{ display: "flex", justifyContent: "space-between", marginTop: 4 }}>
                  <span style={{ fontSize: 10, color: "#a89d88" }}>{poles.low}</span>
                  <span style={{ fontSize: 10, color: "#a89d88" }}>{poles.high}</span>
                </div>
              </button>
              {open ? (
                <div style={{ marginTop: 8 }}>
                  {unassessed || score == null ? (
                    <div style={{ fontSize: 13, color: "#a89d88" }}>{row?.note || "Not yet assessed."}</div>
                  ) : (
                    <ReceiptList receipts={sources} emptyLabel="This score is missing a clickable source and should be treated as incomplete." />
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
