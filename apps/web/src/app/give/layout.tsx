import { DonorShell } from "./_components/donor-shell";

// Donor app (the prototype's app.html): home town, explore, my donations, news and profile.
export default function GiveLayout({ children }: LayoutProps<"/give">) {
  return <DonorShell>{children}</DonorShell>;
}
