import {
  DIMENSION_ORDER,
  MAINSTREAM_CENTER,
  CENTER_BAND,
  clampThumbprintScore,
} from "../lib/thumbprintFraming";
import { DIMENSION_COLORS, DIMENSION_ICONS } from "../lib/l1Questions";

export default function ThumbprintChart({
  scores,
  size = 240,
  showMainstream = false,
  stroke = "#c9a84c",
  fill = "rgba(201,168,76,0.07)",
  emptyLabel = "Not answered yet",
}) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.36;
  const dims = DIMENSION_ORDER;

  const pt = (i, rr) => {
    const a = (Math.PI * 2 * i) / dims.length - Math.PI / 2;
    return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)];
  };

  const answered = dims.map((dim) => {
    const raw = scores?.[dim];
    if (raw == null || raw === "" || Number.isNaN(Number(raw))) return null;
    return clampThumbprintScore(raw);
  });
  const answeredCount = answered.filter((value) => value != null).length;

  const scorePoint = (i) => {
    if (answered[i] == null) return null;
    return pt(i, (answered[i] / 100) * r);
  };

  const polygonPts = answeredCount === dims.length
    ? dims.map((_, i) => scorePoint(i))
    : [];

  const segments = [];
  if (answeredCount >= 3 && answeredCount < dims.length) {
    for (let i = 0; i < dims.length; i += 1) {
      const next = (i + 1) % dims.length;
      if (answered[i] == null || answered[next] == null) continue;
      segments.push([scorePoint(i), scorePoint(next)]);
    }
  }

  const bandOuter = dims.map((_, i) => pt(i, (CENTER_BAND.high / 100) * r));
  const bandInner = dims.map((_, i) => pt(i, (CENTER_BAND.low / 100) * r)).reverse();
  const midRing = dims.map((_, i) => pt(i, (MAINSTREAM_CENTER / 100) * r));

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={answeredCount ? "Issue thumbprint" : emptyLabel}
      style={{ maxWidth: "100%", height: "auto", display: "block" }}
    >
      {[0.25, 0.5, 0.75, 1].map((f) => {
        const rp = dims.map((_, i) => pt(i, f * r));
        return (
          <polygon
            key={f}
            points={rp.map((p) => p.join(",")).join(" ")}
            fill="none"
            stroke="rgba(201,168,76,0.07)"
            strokeWidth="1"
          />
        );
      })}
      {dims.map((_, i) => {
        const [x, y] = pt(i, r);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(201,168,76,0.09)" strokeWidth="1" />;
      })}
      {showMainstream && (
        <>
          <polygon
            points={[...bandOuter, ...bandInner].map((p) => p.join(",")).join(" ")}
            fill="rgba(201,168,76,0.14)"
            fillRule="evenodd"
            stroke="none"
          />
          <polygon
            points={midRing.map((p) => p.join(",")).join(" ")}
            fill="none"
            stroke="rgba(232,223,200,0.55)"
            strokeWidth="1.4"
            strokeDasharray="4 3"
          />
        </>
      )}
      {polygonPts.length === dims.length && (
        <polygon
          points={polygonPts.map((p) => p.join(",")).join(" ")}
          fill={fill}
          stroke={stroke}
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}
      {segments.map((pair, i) => (
        <line
          key={`seg-${i}`}
          x1={pair[0][0]}
          y1={pair[0][1]}
          x2={pair[1][0]}
          y2={pair[1][1]}
          stroke={stroke}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      ))}
      {dims.map((dim, i) => {
        const point = scorePoint(i);
        if (point) {
          return (
            <circle
              key={dim}
              cx={point[0]}
              cy={point[1]}
              r={5.5}
              fill={DIMENSION_COLORS[dim]}
              opacity={0.95}
            />
          );
        }
        const [x, y] = pt(i, r);
        return (
          <circle
            key={dim}
            cx={x}
            cy={y}
            r={4}
            fill="none"
            stroke="rgba(232,223,200,0.35)"
            strokeWidth="1.4"
          />
        );
      })}
      {dims.map((dim, i) => {
        const [x, y] = pt(i, r + 18);
        return (
          <text
            key={`label-${dim}`}
            x={x}
            y={y}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize="9"
            fontFamily="var(--tl-sans)"
            fontWeight="700"
            fill={DIMENSION_COLORS[dim]}
            opacity={answered[i] == null ? 0.35 : 0.8}
          >
            {DIMENSION_ICONS[dim]}
          </text>
        );
      })}
    </svg>
  );
}
