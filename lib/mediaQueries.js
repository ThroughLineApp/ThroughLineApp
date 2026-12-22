import supabase from "./supabase";

const PERSON_SELECT = "id, slug, name, role, media_category, show_name, network_or_outlet, parent_or_funding_model, verified_status_note, bio, photo_url, image_credit, image_source_url, initials, links, assessment_status";
const SHOW_SELECT = "id, slug, name, media_category, network_or_outlet, parent_or_funding_model, bio, photo_url, image_credit, image_source_url, image_kind, monogram, links, assessment_status, thumbprint_note";

export async function loadMediaDirectory() {
  const [peopleRes, showsRes, membershipRes, assessmentRes] = await Promise.all([
    supabase.from("commentators").select(PERSON_SELECT).eq("published", true).eq("editorial_status", "approved").order("name"),
    supabase.from("commentator_shows").select(SHOW_SELECT).eq("published", true).eq("editorial_status", "approved").order("name"),
    supabase.from("commentator_memberships").select("show_id, commentator_id, role, sort_order"),
    supabase.from("commentator_funding_assessments").select("subject_type, subject_id, transparency_level, transparency_label, influence_level, influence_label, parent_or_model, funding_summary, assessed"),
  ]);

  const error = peopleRes.error || showsRes.error || membershipRes.error || assessmentRes.error;
  if (error) throw error;

  const assessments = {};
  for (const row of assessmentRes.data || []) {
    assessments[`${row.subject_type}:${row.subject_id}`] = row;
  }

  return {
    people: peopleRes.data || [],
    shows: showsRes.data || [],
    memberships: membershipRes.data || [],
    assessments,
  };
}

export async function loadPersonProfile(slug) {
  const { data: person, error } = await supabase
    .from("commentators")
    .select(PERSON_SELECT)
    .eq("slug", slug)
    .eq("published", true)
    .eq("editorial_status", "approved")
    .maybeSingle();
  if (error) throw error;
  if (!person) return null;

  const [assessmentRes, receiptRes, pillarRes, membershipRes] = await Promise.all([
    supabase.from("commentator_funding_assessments").select("*").eq("subject_type", "person").eq("subject_id", person.id).maybeSingle(),
    supabase.from("commentator_receipts").select("*").eq("subject_type", "person").eq("subject_id", person.id).order("sort_order"),
    supabase.from("commentator_pillar_scores").select("*").eq("subject_type", "person").eq("subject_id", person.id),
    supabase.from("commentator_memberships").select("show_id, role, sort_order").eq("commentator_id", person.id),
  ]);
  if (assessmentRes.error || receiptRes.error || pillarRes.error || membershipRes.error) {
    throw assessmentRes.error || receiptRes.error || pillarRes.error || membershipRes.error;
  }

  const showIds = (membershipRes.data || []).map((row) => row.show_id);
  let shows = [];
  if (showIds.length) {
    const showsRes = await supabase.from("commentator_shows").select(SHOW_SELECT).in("id", showIds);
    if (showsRes.error) throw showsRes.error;
    shows = showsRes.data || [];
  }

  return {
    person,
    assessment: person.assessment_status === "assessed" ? assessmentRes.data : null,
    receipts: receiptRes.data || [],
    pillars: person.assessment_status === "assessed" ? (pillarRes.data || []) : [],
    shows,
  };
}

export async function loadShowProfile(slug) {
  const { data: show, error } = await supabase
    .from("commentator_shows")
    .select(SHOW_SELECT)
    .eq("slug", slug)
    .eq("published", true)
    .eq("editorial_status", "approved")
    .maybeSingle();
  if (error) throw error;
  if (!show) return null;

  const [assessmentRes, receiptRes, pillarRes, membershipRes] = await Promise.all([
    supabase.from("commentator_funding_assessments").select("*").eq("subject_type", "show").eq("subject_id", show.id).maybeSingle(),
    supabase.from("commentator_receipts").select("*").eq("subject_type", "show").eq("subject_id", show.id).order("sort_order"),
    supabase.from("commentator_pillar_scores").select("*").eq("subject_type", "show").eq("subject_id", show.id),
    supabase.from("commentator_memberships").select("commentator_id, role, sort_order").eq("show_id", show.id).order("sort_order"),
  ]);
  if (assessmentRes.error || receiptRes.error || pillarRes.error || membershipRes.error) {
    throw assessmentRes.error || receiptRes.error || pillarRes.error || membershipRes.error;
  }

  const hostIds = (membershipRes.data || []).map((row) => row.commentator_id);
  let hosts = [];
  let hostAssessments = {};
  if (hostIds.length) {
    const [hostsRes, hostAssessRes] = await Promise.all([
      supabase.from("commentators").select(PERSON_SELECT).in("id", hostIds),
      supabase.from("commentator_funding_assessments").select("*").eq("subject_type", "person").in("subject_id", hostIds),
    ]);
    if (hostsRes.error || hostAssessRes.error) throw hostsRes.error || hostAssessRes.error;
    const byId = {};
    for (const host of hostsRes.data || []) byId[host.id] = host;
    hosts = (membershipRes.data || []).map((row) => byId[row.commentator_id]).filter(Boolean);
    for (const row of hostAssessRes.data || []) hostAssessments[row.subject_id] = row;
  }

  return {
    show,
    assessment: show.assessment_status === "assessed" ? assessmentRes.data : null,
    receipts: receiptRes.data || [],
    pillars: pillarRes.data || [],
    hosts,
    hostAssessments,
  };
}
