import { useEffect, useState } from "react";
import Nav from "../components/Nav";
import SeoHead from "../components/SeoHead";
import supabase from "../lib/supabase";
import { formatAmountFull } from "../lib/feedUtils";
import { formatDonorNamesClient } from "../lib/formatDonorNamesClient";

export default function PacIndexPage() {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    supabase
      .from("pac_attributions")
      .select("committee_id, committee_name, logo_url, industry")
      .not("industry", "is", null)
      .order("committee_name")
      .limit(80)
      .then(async ({ data }) => {
        const rows = data || [];
        const formatted = await formatDonorNamesClient(rows.map((row) => row.committee_name));
        setRows(rows.map((row) => ({ ...row, committee_name: formatted[row.committee_name] || row.committee_name })));
      });
  }, []);

  return (
    <>
      <SeoHead title="Committees · Throughline" description="Open a committee to see recipients, totals over time, and votes by members it funded." />
      <Nav />
      <main style={{ maxWidth: 860, margin: "0 auto", padding: "24px 16px 72px", color: "#f3ead4" }}>
        <h1 style={{ fontFamily: "var(--tl-sans)" }}>Committees</h1>
        <p style={{ color: "#cbbfa6" }}>Each page lists recipients, dated totals, and votes by members the committee funded.</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {rows.map((row) => (
            <a key={row.committee_id} href={`/pac/${row.committee_id}`} style={{ display: "flex", gap: 12, alignItems: "center", color: "#f3ead4", textDecoration: "none", background: "#12141c", borderRadius: 12, padding: 12 }}>
              {row.logo_url ? <img src={row.logo_url} alt="" style={{ width: 40, height: 40, objectFit: "contain", background: "#f7f4ec", borderRadius: 8 }} /> : null}
              <span>{row.committee_name}</span>
            </a>
          ))}
        </div>
      </main>
    </>
  );
}
