"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { houseProgramHref } from "@/lib/house";

/** Sends an old program link to the house page's Finance tab; "#donate" or "#stage-2" become what to scroll to. */
export function ForwardToHouse({ house, programId }: { house: string; programId: string }) {
  const router = useRouter();
  useEffect(() => {
    const focus = window.location.hash.slice(1);
    router.replace(houseProgramHref(house, programId, /^(donate|stage-\d+)$/.test(focus) ? focus : undefined));
  }, [router, house, programId]);
  return (
    <p style={{ padding: "96px 20px", textAlign: "center" }}>
      <Link href={houseProgramHref(house, programId)}>Opening the house of worship…</Link>
    </p>
  );
}
