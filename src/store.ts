import { useSyncExternalStore } from "react";
import { emptyData, type Data } from "./model";
import { dataSchema } from "../server/validation";
const key = "avenyx-lacrosse-v1";
interface Snapshot {
  data: Data;
  revision: number;
  synced: number;
  workspace: string;
}
let storageIssue = "";
let rawSaved = "";
let snapshot: Snapshot = {
  data: emptyData,
  revision: 0,
  synced: 0,
  workspace: crypto.randomUUID(),
};
try {
  rawSaved = localStorage.getItem(key) || "";
  if (rawSaved) {
    const saved = JSON.parse(rawSaved);
    if (
      typeof saved.workspace !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(saved.workspace) ||
      !Number.isInteger(saved.revision) ||
      !Number.isInteger(saved.synced)
    )
      throw Error("Invalid saved workspace");
    snapshot = { ...saved, data: dataSchema.parse(saved.data) };
  }
} catch {
  storageIssue =
    "Saved data could not be read. It has been preserved. Save the recovery file or restore a valid backup before continuing.";
}
const listeners = new Set<() => void>();
let status = "Saved on this device";
const emit = () => listeners.forEach((l) => l());
function persist(next: Snapshot) {
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    status = "Couldn’t save on this device. Storage is full or unavailable.";
    emit();
    throw new Error(status);
  }
  snapshot = next;
  emit();
}
export const store = {
  get: () => snapshot.data,
  workspace: () => snapshot.workspace,
  issue: () => storageIssue,
  recovery: () => rawSaved,
  update(fn: (data: Data) => Data) {
    const next = {
      ...snapshot,
      data: fn(snapshot.data),
      revision: snapshot.revision + 1,
    };
    if (storageIssue) throw new Error(storageIssue);
    persist(next);
    status = "Saved locally · sync pending";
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
// A private, unguessable workspace capability isolates no-login v1 data. Pending
// local changes win; this is single-device sync, not collaborative conflict resolution.
export function sync(): Promise<void> {
  if (syncing) return syncing;
  if (!navigator.onLine || storageIssue) return Promise.resolve();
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
        status =
          sent.revision > 0
            ? "Saved locally & in cloud"
            : "Saved on this device";
        emit();
        break;
      }
      status = "Syncing…";
      emit();
      const res = await fetch("/lacrosse/api/sync", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Workspace-Key": sent.workspace,
        },
        body: JSON.stringify(sent.data),
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(String(res.status));
      if (snapshot.workspace !== sent.workspace) continue;
      persist({ ...snapshot, synced: sent.revision });
      status = "Saved locally & in cloud";
      emit();
    } while (snapshot.revision !== snapshot.synced);
  } catch {
    status = navigator.onLine
      ? "Saved locally · cloud unavailable"
      : "Saved locally · offline";
    emit();
  }
}
window.addEventListener("online", () => void sync());
window.addEventListener("storage", (e) => {
  if (e.key === key && e.newValue) {
    try {
      const saved = JSON.parse(e.newValue);
      snapshot = { ...saved, data: dataSchema.parse(saved.data) };
      emit();
    } catch {
      status = "Another tab wrote unreadable data. Reload to recover.";
      emit();
    }
  }
});
setInterval(() => void sync(), 30000);
void sync();

export const backup = () => ({
  version: 1,
  workspace: snapshot.workspace,
  data: snapshot.data,
});
export function restoreBackup(value: unknown) {
  if (
    !value ||
    typeof value !== "object" ||
    !("workspace" in value) ||
    !("data" in value) ||
    typeof value.workspace !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(value.workspace)
  )
    throw new Error("Invalid backup file");
  const data = dataSchema.parse(value.data);
  persist({
    workspace: value.workspace,
    data,
    revision: snapshot.revision + 1,
    synced: 0,
  });
  storageIssue = "";
  localStorage.removeItem("lacrosse-demo");
  void sync();
}
