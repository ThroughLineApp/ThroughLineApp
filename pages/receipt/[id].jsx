import { useEffect, useState } from "react";
import Head from "next/head";
import supabase from "../../lib/supabase";
import Nav from "../../components/Nav";
import ThroughlineDetail from "../../components/ThroughlineDetail";
import { donorDisplayName } from "../../lib/donorDisplay";
import displayNames from "../../lib/donorDisplayNames";

const { loadDisplayNameMap, formatDonorName } = displayNames;
import { billHref } from "../../lib/billLinks";
import { useAuth } from "../../lib/auth";
import beliefScoring from "../../lib/beliefScoring";
import { viewerVoteAlignment } from "../../lib/feedAlignment";
import { enrichFeedEvents } from "../../lib/enrichFeed";
import { billBrief } from "../../lib/billBrief";
import { billBriefStore } from "../../lib/billBriefStore";

const { userDimensionScores } = beliefScoring;

function storyFromEvent(event, politician, attribution) {
  const pacId = /^C\d{8}$/i.test(event.donor_name || "") ? String(event.donor_name).toUpperCase() : null;
  return {
    id: event.id,
    politicianId: event.politician_id,
    politicianName: politician?.name || "Member of Congress",
    bioguideId: politician?.bioguide_id || null,
    party: politician?.party || null,
    state: politician?.state || null,
    billName: event.short_title || event.bill_title || event.bill_name_enriched || event.bill_name || "Recorded vote",
    billTitle: event.official_title || event.bill_title || null,
    officialTitle: event.official_title || event.bill_title || null,
    shortTitle: event.short_title || null,
    proceduralStep: event.procedural_step || null,
    voteQuestion: event.vote_question || event.bill_name || null,
    bill_id: event.bill_id || null,
    policyArea: event.policy_area || null,
    billSummary: event.bill_summary || event.throughline_summary || null,
    voteDate: event.vote_date,
    howVoted: event.how_voted,
    donorInterestVote: event.donor_interest_vote || null,
    donorInterestSide: event.donor_interest_side || null,
    donorInterestRule: event.donor_interest_rule || null,
    issues: event.issue_tags?.length ? event.issue_tags : [],
    dimension: event.dimension || null,
    billUrl: billHref(event.bill_link, event.source_url),
    voteUrl: event.source_url || null,
    statement: null,
    donors: [{
      pacId,
      name: donorDisplayName(event),
      amount: event.donation_amount,
      date: event.donation_date,
      fecUrl: pacId ? `https://www.fec.gov/data/committee/${pacId}/` : null,
      donationKind: attribution?.donation_kind || event.donation_kind || "pac",
      causeLabel: attribution?.cause_label || event.donor_industry || null,
      connectedOrganization: attribution?.connected_organization || null,
      whoTheyAre: attribution?.who_they_are || null,
      logoUrl: attribution?.logo_url || null,
      committeeType: attribution?.committee_type || null,
      designation: attribution?.designation || null,
      organizationType: attribution?.organization_type || event.organization_type || null,
    }],
  };
}

export default function ReceiptPage({ event, politician }) {
  const pacId = event && /^C\d{8}$/i.test(event.donor_name || "") ? String(event.donor_name).toUpperCase() : null;
  const [profile, setProfile] = useState(null);
  const { user, profile: authProfile } = useAuth();

  useEffect(() => {
    if (!event?.politician_id || !pacId) return;
    fetch(`/api/donor-profile?politician_id=${event.politician_id}&pac_id=${pacId}`)
      .then((res) => res.json())
      .then(setProfile)
      .catch(() => setProfile(null));
  }, [event, pacId]);

  const scores = user ? userDimensionScores(authProfile) : null;
  const baseStory = event ? storyFromEvent(event, politician, profile?.attribution) : null;
  const story = baseStory ? {
    ...baseStory,
    voteAlignment: viewerVoteAlignment(baseStory.howVoted, baseStory.issues, scores),
    caresIssue: scores && (baseStory.issues || []).find((issue) => scores[issue] != null) || null,
  } : null;

  return (
    <>
      <Head><title>{politician?.name || "Receipt"} throughline</title></Head>
      <Nav />
      <main style={{ maxWidth: 860, margin: "0 auto", padding: "24px 16px 64px", background: "#0a0b0d", minHeight: "100vh" }}>
        {story ? <ThroughlineDetail story={story} profile={profile} /> : <p style={{ color: "#e8dfc8" }}>Receipt not found.</p>}
      </main>
    </>
  );
}

export async function getServerSideProps({ params }) {
  const { id } = params;
  const { data: event, error } = await supabase.from("throughline_events").select("*").eq("id", id).single();
  if (error || !event) return { props: { event: null, politician: null } };
  let politician = null;
  if (event.politician_id) {
    const { data } = await supabase
      .from("politicians")
      .select("id, name, party, state, chamber, bioguide_id, slug")
      .eq("id", event.politician_id)
      .single();
    politician = data || null;
  }
  const pacId = /^C\d{8}$/i.test(event.donor_name || "") ? String(event.donor_name).toUpperCase() : null;
  const [enriched] = await enrichFeedEvents([{
    ...event,
    donor_pac_id: pacId,
    vote_question: event.bill_name,
  }]);
  const brief = await billBrief({
    billLink: event.bill_link,
    billId: event.bill_id,
    voteDate: event.vote_date,
    policyArea: enriched?.policy_area,
    officialTitle: enriched?.official_title || enriched?.bill_title || event.bill_name_enriched || event.bill_name,
    cacheOnly: true,
  }, billBriefStore());
  const displayMap = await loadDisplayNameMap(supabase);
  const source = enriched || event;
  const formattedEvent = {
    ...source,
    donor_pac_name: formatDonorName(source.donor_pac_name || source.donor_name, displayMap),
  };
  return { props: { event: { ...formattedEvent, bill_summary: brief.summary || null }, politician } };
}
