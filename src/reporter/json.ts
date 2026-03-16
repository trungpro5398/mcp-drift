import type { DiffReport } from "../utils/types.js";

export function formatJSON(report: DiffReport): string {
  return JSON.stringify(report, null, 2);
}
