import { useSyncExternalStore } from "react";
import { emptyData, type Data } from "./model";
import { dataSchema } from "../server/validation";
interface Snapshot {
  data: Data;
  revision: number;
  synced: number;
  workspace: string;
}
const guestKey = "lacrosse-guest-session";
let accountId: string | null = null;
let ready = false;
let storageIssue = "",
  rawSaved = "";
const fresh = (): Snapshot => ({
  data: emptyData,
  revision: 0,
  synced: 0,
  workspace: crypto.randomUUID(),
});
let snapshot = fresh();
function read(storage: Storage, key: string) {
  rawSaved = storage.getItem(key) || "";
  if (!rawSaved) return null;
  const saved = JSON.parse(rawSaved);
  if (
    typeof saved.workspace !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(saved.workspace) ||
    !Number.isInteger(saved.revision) ||
    !Number.isInteger(saved.synced)
  )
    throw Error("Invalid saved workspace");
  return { ...saved, data: dataSchema.parse(saved.data) } as Snapshot;
}
try {
  snapshot = read(sessionStorage, guestKey) ?? fresh();
} catch {
  storageIssue =
    "Saved data could not be read. Save a recovery file or restore a valid backup before continuing.";
}
const listeners = new Set<() => void>();
let status = "Temporary guest session · sign in to save";
const emit = () => listeners.forEach((fn) => fn());
const cacheKey = (id: string) => `lacrosse-account-${id}`;
function persist(next: Snapshot) {
  try {
    (accountId ? localStorage : sessionStorage).setItem(
      accountId ? cacheKey(accountId) : guestKey,
      JSON.stringify(next),
    );
  } catch {
    status = "Couldn’t save on this device. Storage is full or unavailable.";
    emit();
    throw Error(status);
  }
  snapshot = next;
  emit();
}
function merge(remote: Data, local: Data): Data {
  return Object.fromEntries(
    (Object.keys(remote) as (keyof Data)[]).map((key) => [
      key,
      [
        ...new Map(
          [...remote[key], ...local[key]].map((row) => [row.id, row]),
        ).values(),
      ],
    ]),
  ) as unknown as Data;
}
let transition: Promise<void> = Promise.resolve();
export function setAccount(id: string | null): Promise<void> {
  transition = transition.catch(() => {}).then(() => changeAccount(id));
  return transition;
}
async function changeAccount(id: string | null) {
  if (ready && id === accountId) return;
  if (!ready && id === null && accountId === null) {
    ready = true;
    emit();
    return;
  }
  await syncing;
  const guest =
    accountId === null
      ? snapshot.data
      : id === accountId
        ? (read(sessionStorage, guestKey)?.data ?? emptyData)
        : emptyData;
  accountId = id;
  ready = false;
  storageIssue = "";
  snapshot = fresh();
  emit();
  if (!id) {
    sessionStorage.removeItem(guestKey);
    sessionStorage.removeItem("lacrosse-demo");
    status = "Temporary guest session · sign in to save";
    ready = true;
    emit();
    return;
  }
  try {
    const cached = read(localStorage, cacheKey(id));
    snapshot = cached
      ? { ...cached, workspace: id }
      : { ...fresh(), workspace: id };
    status = "Loading your recordings…";
    emit();
    const response = await fetch("/lacrosse/api/sync", {
      headers: { "X-Account-Id": id },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw Error("Unable to load your account library");
    const remote = dataSchema.parse(await response.json());
    // Pending snapshots include deletions, so replace rather than union with stale cloud rows.
    const base = snapshot.revision !== snapshot.synced ? snapshot.data : remote;
    const data = merge(base, guest);
    const changed = JSON.stringify(data) !== JSON.stringify(remote);
    persist({ data, workspace: id, revision: changed ? 1 : 0, synced: 0 });
    sessionStorage.removeItem(guestKey);
    ready = true;
    status = "Saved to your account";
    emit();
    await sync();
  } catch {
    // Preserve offline account changes and guest work without uploading over an unread library.
    status = "Account library unavailable · reconnect to load and save";
    ready = false;
    emit();
  }
}
export const store = {
  get: () => snapshot.data,
  workspace: () => snapshot.workspace,
  hasLegacy: () => !!localStorage.getItem("avenyx-lacrosse-v1"),
  importLegacy() {
    if (!accountId || !ready)
      throw Error("Sign in to import device recordings.");
    const old = read(localStorage, "avenyx-lacrosse-v1");
    if (!old) return;
    store.update((data) => merge(data, old.data));
    localStorage.removeItem("avenyx-lacrosse-v1");
    emit();
  },
  issue: () => storageIssue,
  recovery: () => rawSaved,
  update(fn: (data: Data) => Data) {
    if (storageIssue) throw Error(storageIssue);
    if (accountId && !ready)
      throw Error("Reconnect to load your account before recording.");
    persist({
      ...snapshot,
      data: fn(snapshot.data),
      revision: snapshot.revision + 1,
    });
    status = accountId
      ? "Saved locally · account sync pending"
      : "Temporary guest session · sign in to save";
    emit();
    void sync();
  },
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  status: () => status,
};
export function useData() {
  return useSyncExternalStore(store.subscribe, store.get);
}
export function useStatus() {
  return useSyncExternalStore(store.subscribe, store.status);
}
let syncing: Promise<void> | null = null;
export function sync(): Promise<void> {
  if (syncing) return syncing;
  if (!accountId || !ready || !navigator.onLine || storageIssue)
    return Promise.resolve();
  syncing = performSync().finally(() => {
    syncing = null;
  });
  return syncing;
}
async function performSync() {
  try {
    do {
      const sent = snapshot;
      if (sent.revision === sent.synced) {
        status = "Saved to your account";
        emit();
        break;
      }
      status = "Saving to your account…";
      emit();
      const res = await fetch("/lacrosse/api/sync", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Account-Id": sent.workspace,
        },
        body: JSON.stringify(sent.data),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw Error(String(res.status));
      if (snapshot.workspace !== sent.workspace) return;
      persist({ ...snapshot, synced: sent.revision });
      status = "Saved to your account";
      emit();
    } while (snapshot.revision !== snapshot.synced);
  } catch {
    status = "Saved locally · account sync pending";
    emit();
  }
}
window.addEventListener("online", () => {
  if (accountId && !ready) void setAccount(accountId);
  else void sync();
});
setInterval(() => void sync(), 30000);
export const backup = () => ({
  version: 1,
  workspace: snapshot.workspace,
  data: snapshot.data,
});
export function restoreBackup(value: unknown) {
  if (!value || typeof value !== "object" || !("data" in value))
    throw Error("Invalid backup file");
  const data = dataSchema.parse(value.data);
  storageIssue = "";
  persist({ ...snapshot, data, revision: snapshot.revision + 1, synced: 0 });
  sessionStorage.removeItem("lacrosse-demo");
  void sync();
}
