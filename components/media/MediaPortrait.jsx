import { useState } from "react";
import { initialsFromName, mediaStyle } from "../../lib/mediaCatalog";

export default function MediaPortrait({
  src,
  alt,
  initials,
  category,
  height = 220,
  contain = false,
  credit = null,
  containBackground = "#ffffff",
}) {
  const [failed, setFailed] = useState(false);
  const style = mediaStyle(category);
  const label = initials || initialsFromName(alt);

  if (!src || failed) {
    return (
      <div
        aria-label={alt}
        style={{
          width: "100%",
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: `linear-gradient(135deg, ${style.bg}, #161922)`,
          color: "#e8dfc8",
          fontFamily: "var(--tl-sans)",
          fontSize: height > 80 ? 42 : 16,
          fontWeight: 700,
          letterSpacing: 1,
        }}
      >
        {label}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      title={credit || alt}
      onError={() => setFailed(true)}
      style={{
        width: "100%",
        height,
        objectFit: contain ? "contain" : "cover",
        objectPosition: contain ? "center" : "center top",
        padding: contain ? 18 : 0,
        display: "block",
        background: contain ? containBackground : "#161922",
      }}
    />
  );
}
