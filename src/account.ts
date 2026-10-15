import { setAccount } from "./store";
import { useSyncExternalStore } from "react";
export interface AccountState {
  user: { id: string; email: string } | null;
  subscribed: boolean;
  freeGame: { workspace: string; game_id: string } | null;
  billingReady: boolean;
  providers: { google: boolean; apple: boolean };
}
let state: AccountState = {
  user: null,
  subscribed: false,
  freeGame: null,
  billingReady: false,
  providers: { google: false, apple: false },
};
const listeners = new Set<() => void>();
export function useAccount() {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
}
let refreshVersion = 0;
export async function refreshAccount() {
  const version = ++refreshVersion;
  try {
    const r = await fetch("/lacrosse/api/auth/me");
    if (r.ok) {
      const next: AccountState = await r.json();
      if (version !== refreshVersion) return;
      await setAccount(next.user?.id ?? null);
      if (version !== refreshVersion) return;
      state = next;
      listeners.forEach((fn) => fn());
    }
  } catch {
    /* Tracking remains available offline; protected downloads require a connection. */
  }
}
export function openAccount(upgrade = false) {
  window.dispatchEvent(
    new CustomEvent("lacrosse:account", { detail: { upgrade } }),
  );
}
export async function billing(path: "checkout" | "portal") {
  const r = await fetch(`/lacrosse/api/billing/${path}`, { method: "POST" });
  const data = (await r.json()) as { error: string; url: string };
  if (!r.ok) throw Error(data.error);
  location.assign(data.url);
}
void refreshAccount();
window.addEventListener("focus", () => void refreshAccount());
