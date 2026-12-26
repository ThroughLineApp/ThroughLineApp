import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import ProfileShell from "../../../components/media/ProfileShell";
import { loadPersonProfile } from "../../../lib/mediaQueries";
import { formatMediaPersonSubtitle } from "../../../lib/mediaCatalog";

export default function MediaPersonPage() {
  const router = useRouter();
  const [state, setState] = useState({ loading: true, data: null, missing: false });

  useEffect(() => {
    if (!router.isReady) return;
    const slug = Array.isArray(router.query.slug) ? router.query.slug[0] : router.query.slug;
    if (!slug) return;
    let cancelled = false;
    setState({ loading: true, data: null, missing: false });
    loadPersonProfile(slug)
      .then((data) => {
        if (cancelled) return;
        setState({ loading: false, data, missing: !data });
      })
      .catch(() => {
        if (!cancelled) setState({ loading: false, data: null, missing: true });
      });
    return () => { cancelled = true; };
  }, [router.isReady, router.query.slug]);

  if (state.loading) {
    return <div style={{ minHeight: "100vh", background: "#0a0b0d", color: "#a89d88", padding: 40 }}>Loading profile…</div>;
  }

  const person = state.data?.person;
  return (
    <ProfileShell
      kind="person"
      missing={state.missing}
      title={person?.name}
      subtitle={person ? formatMediaPersonSubtitle(person.network_or_outlet, person.show_name) : ""}
      category={person?.media_category}
      photoUrl={person?.photo_url}
      imageCredit={person?.image_credit}
      imageSourceUrl={person?.image_source_url}
      initials={person?.initials}
      assessment={state.data?.assessment}
      bio={person?.bio}
      links={person?.links || []}
      fundingSummary={state.data?.assessment?.funding_summary}
      parentOrModel={state.data?.assessment?.parent_or_model || person?.parent_or_funding_model}
      receipts={state.data?.receipts || []}
      pillars={state.data?.pillars || []}
      shows={state.data?.shows || []}
    />
  );
}
