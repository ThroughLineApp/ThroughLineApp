import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Nav from "../../components/Nav";
import ThroughlineDetail from "../../components/ThroughlineDetail";
import landingThroughlineData from "../../data/landingThroughlines";
import { useAuth } from "../../lib/auth";
import beliefScoring from "../../lib/beliefScoring";
import { viewerVoteAlignment } from "../../lib/feedAlignment";

const { userDimensionScores } = beliefScoring;

export default function ThroughlineDetailPage() {
  const router = useRouter();
  const { user, profile } = useAuth();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const base = landingThroughlineData.landingThroughlines.find((item) => item.id === id) || null;
  const [donorProfile, setDonorProfile] = useState(null);
  const [attribution, setAttribution] = useState(null);
  const [billSummary, setBillSummary] = useState(null);
  const [policyArea, setPolicyArea] = useState(null);
  const pacId = base?.donors?.[0]?.pacId;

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
    donors: (base.donors || []).map((donor, index) => index === 0 && attribution ? {
      ...donor,
      causeLabel: attribution.cause_label,
      connectedOrganization: attribution.connected_organization,
      whoTheyAre: attribution.who_they_are,
      donationKind: attribution.donation_kind,
      logoUrl: attribution.logo_url,
      committeeType: attribution.committee_type,
      designation: attribution.designation,
      organizationType: attribution.organization_type,
    } : donor),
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
