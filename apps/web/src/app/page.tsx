import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">intereliJ</h1>
      <p className="text-muted-foreground">
        A shared vault for community funds. Stewards approve each stage, donors
        can object anonymously, and every step is verifiable on Stellar.
      </p>
      <Button disabled>Coming soon</Button>
    </main>
  );
}
