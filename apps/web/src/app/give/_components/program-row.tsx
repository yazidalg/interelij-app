"use client";

import Link from "next/link";
import { Icon, Ring } from "@/components/proto/icon";
import type { DashProgram } from "@/lib/dashboard";
import { saveProfile, useDonorProfile } from "@/lib/donor-profile";
import type { T } from "@/lib/i18n";
import { formatFiat } from "@/lib/asean";
import { faith, formatUsdc } from "@/lib/program";
import { townShort } from "@/lib/places";
import { houseId, houseProgramHref } from "@/lib/house";

// One program in the donor list (the prototype's "hrow" card). Real numbers: raised = escrow balance plus released.
// The picture and the title open the house of worship's public profile; "Details" opens its Finance tab (money in,
// releases, reports). "Donate" goes straight to the program's donate panel.

export const pctOf = (p: DashProgram) => (p.totalUsdc ? Math.min(100, Math.round((p.raisedUsdc / p.totalUsdc) * 100)) : 0);

export function ProgramRow({ p, dist, t, onFocus }: { p: DashProgram; dist: number | null; t: T; onFocus?: (on: boolean) => void }) {
  const profile = useDonorProfile();
  const following = profile.follows.includes(p.id);
  const pct = pctOf(p);
  const released = p.stages.filter((s) => s.status === "released").length;
  const house = `/houses/${houseId(p.stewards)}`;
  const toggle = () => saveProfile({ follows: following ? profile.follows.filter((x) => x !== p.id) : [...profile.follows, p.id] });
  return (
    <article className="hrow" data-pid={p.id} tabIndex={-1} onMouseEnter={() => onFocus?.(true)} onMouseLeave={() => onFocus?.(false)}>
      <Link className="hrow-img" href={house} aria-hidden="true" tabIndex={-1}>
        <Ring />
      </Link>
      <div className="hrow-body">
        <p className="hrow-meta">
          <span className="hrow-faith">{faith(p.worshipType).label}</span>
          {townShort(p.city)}
          {dist !== null && ` · ${dist < 1 ? "<1" : Math.round(dist)} km`}
        </p>
        <h3>
          <Link href={house} title={t("House of worship profile", "Profil rumah ibadah")}>
            {p.name}
          </Link>
        </h3>
        <p className="hrow-prog">{p.description}</p>
        <div className="hrow-bar">
          <span className="bar">
            <span style={{ width: `${pct}%` }} />
          </span>
          <span className="mono">{pct}%</span>
        </div>
        <p className="hrow-nums">
          <span className="mono">{formatUsdc(p.raisedUsdc)}</span>{" "}
          <span className="subtle">
            {t("of", "dari")} {formatUsdc(p.totalUsdc)} ({formatFiat(p.targetFiat, p.currency)})
          </span>
        </p>
        <p className="hrow-trust">
          <Icon name="lock" className="inline-ic" />
          {t(
            `${p.approvalsTarget} of ${p.stewards.length} stewards to release`,
            `${p.approvalsTarget} dari ${p.stewards.length} pengurus untuk cair`,
          )}
          {" · "}
          {t(`${released} of ${p.stages.length} stages paid`, `${released} dari ${p.stages.length} tahap cair`)}
          {" · "}
          {t(`${p.donations} donations`, `${p.donations} donasi`)}
        </p>
        <div className="hrow-actions">
          {p.raisedUsdc < p.totalUsdc && (
            <Link className="btn btn-primary btn-sm" href={houseProgramHref(houseId(p.stewards), p.id, "donate")}>
              {t("Donate", "Donasi")}
            </Link>
          )}
          <Link className="btn btn-quiet btn-sm" href={`${house}#keuangan`}>
            {t("Details", "Detail")}
          </Link>
          <button className={`btn btn-quiet btn-sm follow${following ? " is-on" : ""}`} type="button" aria-pressed={following} onClick={toggle}>
            <Icon name={following ? "approvals" : "plus"} />
            {following ? t("Following", "Diikuti") : t("Follow", "Ikuti")}
          </button>
        </div>
      </div>
    </article>
  );
}
