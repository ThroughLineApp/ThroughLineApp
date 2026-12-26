import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import ProfileShell from "../../../components/media/ProfileShell";
import { loadShowProfile } from "../../../lib/mediaQueries";

export default function MediaShowPage() {
  const router = useRouter();
  const [state, setState] = useState({ loading: true, data: null, missing: false });

  useEffect(() => {
    if (!router.isReady) return;
    const slug = Array.isArray(router.query.slug) ? router.query.slug[0] : router.query.slug;
    if (!slug) return;
    let cancelled = false;
    setState({ loading: true, data: null, missing: false });
    loadShowProfile(slug)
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
    return <div style={{ minHeight: "100vh", background: "#0a0b0d", color: "#a89d88", padding: 40 }}>Loading show…</div>;
  }

  const show = state.data?.show;
  return (
    <ProfileShell
      kind="show"
      missing={state.missing}
      title={show?.name}
      subtitle={show?.network_or_outlet}
      category={show?.media_category}
      photoUrl={show?.photo_url}
      imageCredit={show?.image_credit}
      imageSourceUrl={show?.image_source_url}
      initials={show?.monogram}
      imageKind={show?.image_kind || "logo"}
      assessment={state.data?.assessment}
      bio={show?.bio}
      links={show?.links || []}
      fundingSummary={state.data?.assessment?.funding_summary}
      parentOrModel={state.data?.assessment?.parent_or_model || show?.parent_or_funding_model}
      receipts={state.data?.receipts || []}
      pillars={state.data?.pillars || []}
      pillarNote={show?.thumbprint_note}
      hosts={state.data?.hosts || []}
      hostAssessments={state.data?.hostAssessments || {}}
    />
  );
}
