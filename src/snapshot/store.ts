import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import type { Snapshot } from "../utils/types.js";

const DEFAULT_DIR = join(homedir(), ".mcp-drift");
const DEFAULT_FILE = "snapshot.json";

export function getSnapshotDir(): string {
  return DEFAULT_DIR;
}

export function getSnapshotPath(name?: string): string {
  return join(DEFAULT_DIR, name ?? DEFAULT_FILE);
}

export async function saveSnapshot(
  snapshot: Snapshot,
  path?: string
): Promise<string> {
  const filePath = path ?? getSnapshotPath();
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, JSON.stringify(snapshot, null, 2), "utf-8");
  return filePath;
}

export async function loadSnapshot(path?: string): Promise<Snapshot | null> {
  const filePath = path ?? getSnapshotPath();
  try {
    const raw = await readFile(filePath, "utf-8");
    return JSON.parse(raw) as Snapshot;
  } catch {
    return null;
  }
}

export async function snapshotExists(path?: string): Promise<boolean> {
  const filePath = path ?? getSnapshotPath();
  try {
    await readFile(filePath);
    return true;
  } catch {
    return false;
  }
}
