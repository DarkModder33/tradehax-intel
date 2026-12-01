"use client";

import { useSyncExternalStore } from "react";
import { getServerState, getState, subscribe } from "@/lib/account/store";

/** Current plan and account. Static HTML renders the free state; Pro unlocks after hydration. */
export function useAccount() {
  return useSyncExternalStore(subscribe, getState, getServerState);
}

export function usePlan() {
  return useAccount().plan;
}
