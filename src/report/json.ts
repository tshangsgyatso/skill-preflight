import type { InspectReport } from "../types.js";

export function renderJson(report: InspectReport): string {
  return `${JSON.stringify(report, null, 2)}\n`;
}
