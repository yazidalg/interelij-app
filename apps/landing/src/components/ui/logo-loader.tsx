import type { CSSProperties } from "react";

// The intereliJ mark (ten prayer beads, the same geometry as icon.svg) as a loading indicator: the beads
// gather one by one around the ring while it turns, hold for a beat, then let go, like the demo video's
// logo reveal. Pure CSS (see .ij-loader in globals.css), so it runs before hydration and in server components.

const BEADS = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
  return { x: 16 + Math.cos(a) * 10, y: 16 + Math.sin(a) * 10 };
});

type Props = {
  /** Width and height in px. */
  size?: number;
  /** Visible text under the mark. Without it, screen readers still hear `srLabel`. */
  label?: string;
  /** Announced to screen readers when there is no visible label. */
  srLabel?: string;
  /** Inside a button or a status line that already says what is happening: no role, hidden from screen readers. */
  inline?: boolean;
  className?: string;
  style?: CSSProperties;
};

export function LogoLoader({ size = 40, label, srLabel = "Loading", inline, className, style }: Props) {
  const mark = (
    <svg className="ij-loader__mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <g className="ij-loader__ring">
        {BEADS.map((b, i) => (
          <circle key={i} className="ij-loader__bead" cx={b.x.toFixed(2)} cy={b.y.toFixed(2)} r="2.7" style={{ "--i": i } as CSSProperties} />
        ))}
      </g>
    </svg>
  );
  if (inline) {
    return (
      <span className={["ij-loader ij-loader--inline", className].filter(Boolean).join(" ")} style={style} aria-hidden="true">
        {mark}
      </span>
    );
  }
  return (
    <span role="status" className={["ij-loader", className].filter(Boolean).join(" ")} style={style}>
      {mark}
      {label ? <span className="ij-loader__label">{label}</span> : <span className="ij-loader__sr">{srLabel}</span>}
    </span>
  );
}

/** A centred, full-section loading state for route changes and data that is still on its way. */
export function PageLoader({ label, srLabel }: { label?: string; srLabel?: string }) {
  return (
    <div className="ij-page-loader">
      <LogoLoader size={56} label={label} srLabel={srLabel} />
    </div>
  );
}
