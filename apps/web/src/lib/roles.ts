"use client";

import { useSyncExternalStore } from "react";
import type { IconName } from "@/components/proto/icon";
import { useDonorWallet } from "@/components/wallet/donor-wallet";
import { useStewardWallet } from "@/components/wallet/steward-wallet";
import { storedReceiptCodes } from "@/lib/notes";

// Who is using the app on this device, and what the navigation offers each of them. This is the interface side of
// the roles; the server enforces the steward side on its own (a Freighter session, and membership of the program,
// on every steward route), and an objection needs a zero-knowledge proof of being one of the program's donors.
//
//   visitor  nobody signed in, no gift on this device: browse, give (a passkey wallet is made while giving), verify
//   donor    a passkey wallet or a receipt on this device: also My donations and the donor account menu
//   steward  signed in with Freighter: the board, new programs and stage actions; the donor tabs leave the bar
//
// A steward who also has a donor wallet on the same device is shown as a steward: one role at a time.

export type AppRole = "visitor" | "donor" | "steward";

const noSubscribe = () => () => {};

export function useAppRole(): AppRole {
  const steward = useStewardWallet();
  const donor = useDonorWallet();
  const hasReceipts = useSyncExternalStore(noSubscribe, () => storedReceiptCodes().length > 0, () => false);
  if (steward.address) return "steward";
  return donor.contractId || hasReceipts ? "donor" : "visitor";
}

export type NavItem = [href: string, icon: IconName, en: string, id: string];

const GIVE: NavItem = ["/give", "donations", "Give", "Donasi"];
const EXPLORE: NavItem = ["/give/explore", "search", "Explore", "Jelajah"];
const MINE: NavItem = ["/give/mine", "approvals", "My donations", "Donasiku"];
const NEWS: NavItem = ["/give/news", "activity", "News", "Kabar"];
const DASHBOARD: NavItem = ["/dashboard", "overview", "Dashboard", "Dasbor"];
const BOARD: NavItem = ["/board", "board", "Board", "Pengurus"];
const STEWARDS: NavItem = ["/board", "board", "For stewards", "Untuk pengurus"];
const PROFILE: NavItem = ["/give/profile", "user", "Profile", "Profil"];
const SIGN_IN: NavItem = ["/login", "lock", "Sign in", "Masuk"];

/** Tabs in the top bar on wide screens. */
export const TOP_NAV: Record<AppRole, NavItem[]> = {
  visitor: [GIVE, EXPLORE, NEWS, DASHBOARD, STEWARDS],
  donor: [GIVE, EXPLORE, MINE, NEWS, DASHBOARD],
  steward: [BOARD, EXPLORE, NEWS, DASHBOARD],
};

/** The phone bottom bar: five slots at most. */
export const BOTTOM_NAV: Record<AppRole, NavItem[]> = {
  visitor: [GIVE, EXPLORE, NEWS, DASHBOARD, SIGN_IN],
  donor: [GIVE, EXPLORE, MINE, NEWS, PROFILE],
  steward: [BOARD, EXPLORE, NEWS, DASHBOARD],
};
