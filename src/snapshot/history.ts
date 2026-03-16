import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { getSnapshotDir } from "./store.js";
import type { Snapshot } from "../utils/types.js";

const HISTORY_DIR = "history";

export function getHistoryDir(): string {
  return join(getSnapshotDir(), HISTORY_DIR);
}

export async function saveToHistory(snapshot: Snapshot): Promise<string> {
  const dir = getHistoryDir();
  await mkdir(dir, { recursive: true });

  const timestamp = snapshot.timestamp.replace(/[:.]/g, "-");
  const filename = `snapshot-${timestamp}.json`;
  const path = join(dir, filename);

  await writeFile(path, JSON.stringify(snapshot, null, 2), "utf-8");
  return path;
}

export async function listHistory(): Promise<{ path: string; timestamp: string }[]> {
  const dir = getHistoryDir();
  try {
    const files = await readdir(dir);
    const snapshots = files
      .filter((f) => f.startsWith("snapshot-") && f.endsWith(".json"))
      .sort()
      .reverse();

    return snapshots.map((f) => ({
      path: join(dir, f),
      timestamp: f.replace("snapshot-", "").replace(".json", "").replace(/-/g, (m, i) => {
        // Restore ISO timestamp format roughly
        return i < 20 ? (i === 10 ? "T" : i === 13 || i === 16 ? ":" : "-") : m;
      }),
    }));
  } catch {
    return [];
  }
}

export async function loadHistoryEntry(path: string): Promise<Snapshot | null> {
  try {
    const raw = await readFile(path, "utf-8");
    return JSON.parse(raw) as Snapshot;
  } catch {
    return null;
  }
}

export async function getLastNSnapshots(n: number): Promise<Snapshot[]> {
  const history = await listHistory();
  const snapshots: Snapshot[] = [];

  for (const entry of history.slice(0, n)) {
    const snap = await loadHistoryEntry(entry.path);
    if (snap) snapshots.push(snap);
  }

  return snapshots;
}
