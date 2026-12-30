import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Nav from "../../components/Nav";
import ThroughlineDetail from "../../components/ThroughlineDetail";
import landingThroughlineData from "../../data/landingThroughlines";
import { useAuth } from "../../lib/auth";
import beliefScoring from "../../lib/beliefScoring";
import { viewerVoteAlignment } from "../../lib/feedAlignment";
import { applyPacAttribution } from "../../lib/donorDisplay";
import { formatDonorNamesClient } from "../../lib/formatDonorNamesClient";

const { userDimensionScores } = beliefScoring;

export default function ThroughlineDetailPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const source = landingThroughlineData.landingThroughlines.find((item) => item.id === id) || null;
  const [base, setBase] = useState(source);
  const [donorProfile, setDonorProfile] = useState(null);
  const [attribution, setAttribution] = useState(null);
  const [billSummary, setBillSummary] = useState(null);
  const [policyArea, setPolicyArea] = useState(null);
  const pacId = base?.donors?.[0]?.pacId;

  useEffect(() => {
    setBase(source);
    const names = (source?.donors || []).map((donor) => donor.name);
    if (!names.length) return;
    let cancelled = false;
    formatDonorNamesClient(names).then((formatted) => {
      if (cancelled || !source) return;
      setBase({
        ...source,
        donors: (source.donors || []).map((donor) => ({ ...donor, name: formatted[donor.name] || donor.name })),
      });
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    if (!base?.politicianId || !pacId) return;
    fetch(`/api/donor-profile?politician_id=${base.politicianId}&pac_id=${pacId}`)
      .then((res) => res.json())
      .then(setDonorProfile)
      .catch(() => setDonorProfile(null));
    fetch(`/api/pac-attributions?ids=${pacId}`)
      .then((res) => res.json())
      .then((data) => setAttribution(data.attributions?.[pacId] || null))
      .catch(() => setAttribution(null));
    if (base.billUrl) {
      const params = new URLSearchParams({ url: base.billUrl, vote_date: base.voteDate || "", title: base.billTitle || base.billName || "" });
      fetch(`/api/bill-brief?${params.toString()}`)
        .then((res) => res.json())
        .then((data) => {
          setBillSummary(data.summary || null);
          if (data.policyArea) setPolicyArea(data.policyArea);
        })
        .catch(() => setBillSummary(null));
    }
  }, [base, pacId]);

  const scores = user ? userDimensionScores(profile) : null;
  const story = base ? {
    ...base,
    voteAlignment: viewerVoteAlignment(base.howVoted, base.issues, scores),
    caresIssue: scores && (base.issues || []).find((issue) => scores[issue] != null) || null,
    billSummary: billSummary || base.billSummary || null,
    policyArea: policyArea || base.policyArea || null,
    donors: (base.donors || []).map((donor, index) => index === 0 ? applyPacAttribution(donor, attribution) : donor),
  } : null;

  return (
    <>
      <Head><title>{story ? `${story.politicianName} throughline` : "Throughline"}</title></Head>
      <Nav />
      <main style={{ maxWidth: 860, margin: "0 auto", padding: "24px 16px 64px", color: "#e8dfc8" }}>
        {story ? <ThroughlineDetail story={story} profile={donorProfile} /> : <p>Throughline not found.</p>}
      </main>
    </>
  );
}
