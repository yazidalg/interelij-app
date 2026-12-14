// Stroke icons and the prayer-bead logo from the team prototype (dashboard/core.js), 24px grid.
const P = {
  overview: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
  programs: "M4 6h16M4 12h16M4 18h10",
  approvals: "M5 12.5l4.5 4.5L19 7.5",
  donations: "M12 4v16M4 12h16",
  payouts: "M4 17l5-5 4 4 7-8",
  objections: "M12 4l8 4v5c0 4-3.5 6.5-8 7-4.5-.5-8-3-8-7V8z",
  board: "M9 4.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 7M21 20c0-2.6-1.6-4.8-4-5.6",
  profile: "M4 21V10l8-6 8 6v11M9 21v-6h6v6",
  activity: "M3 12h4l3-8 4 16 3-8h4",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  plus: "M12 6v12M6 12h12",
  close: "M6 6l12 12M18 6L6 18",
  menu: "M4 7h16M4 12h16M4 17h16",
  search: "M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM20 20l-4-4",
  chev: "M8 10l4 4 4-4",
  right: "M10 7l5 5-5 5",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z",
  check: "M6 12.5l4 4L18 8",
  info: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 8v5M12 16.5v.01",
  pin: "M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 7a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  user: "M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 21c0-4 3.6-7 8-7s8 3 8 7",
  share: "M8 12h8M12 8l4 4-4 4M4 4v16h16",
  eye: "M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z",
  globe: "M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z",
} as const;

export type IconName = keyof typeof P;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

// The logo: ten prayer beads in a ring (many faiths pray with beads; see the landing page's "Why prayer beads").
const BEADS: [number, number][] = [
  [130, 31.9], [190.6, 51.6], [228.1, 103.2], [228.1, 166.9], [190.6, 218.5],
  [130, 238.2], [69.4, 218.5], [31.9, 166.9], [31.9, 103.2], [69.4, 51.6],
];

export function Ring() {
  return (
    <svg viewBox="-5.5 -0.5 271 271" aria-hidden="true">
      {BEADS.map(([cx, cy]) => (
        <circle key={`${cx},${cy}`} cx={cx} cy={cy} r={31.9} fill="currentColor" stroke="none" />
      ))}
    </svg>
  );
}
