import { SiteHeader } from "@/components/sections/site-header";
import { Hero } from "@/components/sections/hero";
import { ProgramDashboard } from "@/components/sections/program-dashboard";
import { GovernanceStory } from "@/components/sections/governance-story";
import { PrivacyZK } from "@/components/sections/privacy-zk";
import { LogoPhilosophy } from "@/components/sections/logo-philosophy";
import { Flow, Faq, FooterClosing } from "@/components/sections/static-sections";

export default function Page() {
  return (
    <>
      {/* deal: kind software (fintech) · hero collage · palette teal-on-paper · type urbanist · radius soft ·
          nav-centre · footer-columns · close-word · rhythm surface-pairs · buttons tonal · mark prayer beads ·
          effect: cobe globe in #flow */}
      <SiteHeader />
      <main id="top">
        <Hero />
        <ProgramDashboard />
        <Flow />
        <GovernanceStory />
        <LogoPhilosophy />
        <PrivacyZK />
        <Faq />
      </main>
      <FooterClosing />
    </>
  );
}
