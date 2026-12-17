import { MAIN_ACTION } from "@/lib/program";
import { FlowGlobe } from "./flow-globe";

export function Flow() {
  return (
    <section id="flow" aria-labelledby="flow-h">
      <div className="wrap">
        <FlowGlobe />
      </div>
    </section>
  );
}

const FAQ = [
  {
    q: "Does this use crypto?",
    a: "On the sending side, yes: donors abroad send USDC. On the receiving side every payment stays in the local currency through licensed partners, because that is the legal tender where the house of worship is. Today payouts run in rupiah, in Indonesia.",
  },
  { q: "Are donor names visible?", a: "No. The dashboard shows only receipt codes, and the same code is used to check a donation." },
  { q: "What if the board disagrees?", a: "The funds stay in escrow. A stage is not released until its approval target is met." },
  { q: "Can it be used for zakat?", a: "Not yet. Zakat (obligatory Islamic alms) is regulated in several Asia Pacific countries. In Indonesia it goes through BAZNAS or an official LAZ, so a partnership with those institutions has to come first." },
  { q: "Can it be used with real money yet?", a: "Not yet. intereliJ runs on Stellar testnet as a hackathon prototype." },
];

export function Faq() {
  return (
    <section id="faq" className="ground-surface" aria-labelledby="faq-h">
      <div className="wrap">
        <div className="head">
          <h2 id="faq-h">Questions about intereliJ</h2>
        </div>
        <dl className="faq">
          {FAQ.map((f) => (
            <div key={f.q} className="faq__item">
              <dt>{f.q}</dt>
              <dd>{f.a}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

const COLUMNS = [
  {
    head: "Product",
    links: [
      { href: "#program", label: "Program dashboard" },
      { href: "#flow", label: "Fund flow" },
      { href: "#governance", label: "Governance presets" },
    ],
  },
  {
    head: "Technology",
    links: [
      { href: "https://developers.stellar.org", label: "Stellar" },
      { href: "https://docs.trustlesswork.com", label: "Trustless Work" },
      { href: "https://developer.gaian.network/v2/introduction", label: "Gaian" },
    ],
  },
  {
    head: "Help",
    links: [
      { href: "#faq", label: "FAQ" },
      { href: MAIN_ACTION.href, label: "Email the intereliJ team" },
    ],
  },
];

export function FooterClosing() {
  return (
    <footer className="closing" id="contact" aria-labelledby="close-h">
      <div className="wrap">
        <div className="close">
          <div className="close__head">
            <div>
              <h2 id="close-h">The first program for your house of worship</h2>
              <p className="mt-4 text-[18px]">Pick a preset, split the funds into stages of work, then share the dashboard with your congregation.</p>
            </div>
          </div>
          <p className="close__name" aria-hidden="true">
            intereliJ
          </p>
        </div>
        <div className="footer__dir">
          <div className="footer__cols">
            {COLUMNS.map((c) => (
              <div key={c.head}>
                <h3 className="text-[14px] font-medium">{c.head}</h3>
                <ul className="mt-3 flex flex-col">
                  {c.links.map((l) => (
                    <li key={l.label}>
                      <a href={l.href} className="u-link inline-flex min-h-11 items-center text-[15px] text-muted-foreground">
                        {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
          <p className="footer__legal">intereliJ © 2026 · Prototype for the Build Your Bridge Hackathon on Stellar testnet</p>
        </div>
      </div>
    </footer>
  );
}
