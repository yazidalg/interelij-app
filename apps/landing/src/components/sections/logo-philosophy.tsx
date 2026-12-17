// The three ways the logo's ten prayer beads light up: faith, unity, connectivity. Static, no motion.

// clockwise from the top bead, on the logo's 260 x 271 grid
const BEADS: [number, number][] = [
  [130, 31.9], [190.6, 51.6], [228.1, 103.2], [228.1, 166.9], [190.6, 218.5],
  [130, 238.2], [69.4, 218.5], [31.9, 166.9], [31.9, 103.2], [69.4, 51.6],
];

function Beads({ lit, className }: { lit: (i: number) => boolean; className?: string }) {
  return (
    <svg className={className} viewBox="-5.5 -0.5 271 271" aria-hidden="true">
      {BEADS.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={31.9} fill={lit(i) ? "var(--ink)" : "var(--brand-sage)"} />
      ))}
    </svg>
  );
}

const STATES = [
  { name: "Faith", note: "Every bead, lit", lit: () => true },
  { name: "Unity", note: "Many faiths, one ring", lit: (i: number) => i % 2 === 0 },
  { name: "Connectivity", note: "Abroad, linked home", lit: (i: number) => i >= 1 && i <= 6 },
];

export function LogoPhilosophy() {
  return (
    <section id="beads" aria-label="Faith, unity and connectivity">
      <div className="wrap">
        <ul className="beads__states">
          {STATES.map((s) => (
            <li key={s.name}>
              <Beads lit={s.lit} className="beads__state" />
              <span>
                <b>{s.name}</b>
                <span className="muted">{s.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
