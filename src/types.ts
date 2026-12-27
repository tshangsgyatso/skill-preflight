export type Severity = "critical" | "high" | "medium" | "info";

export type RiskLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";

export type OutputFormat = "terminal" | "json" | "markdown";

export type TargetKind = "local" | "github" | "skills.sh";

export interface Finding {
  id: string;
  rule: string;
  severity: Severity;
  title: string;
  message: string;
  file: string;
  line: number;
  excerpt?: string;
}

export interface SkillManifest {
  path: string;
  name?: string;
  description?: string;
  referencedFiles: string[];
  hasHooksFrontmatter: boolean;
}

export interface ExecutableSurface {
  kind:
    | "script"
    | "hook-config"
    | "lifecycle-script"
    | "plugin"
    | "skill-hooks"
    | "node_modules";
  path: string;
  detail: string;
}

export interface FileInventory {
  root: string;
  files: string[];
  skillManifests: SkillManifest[];
}

export interface ScoreBreakdown {
  base: number;
  deductions: Array<{
    rule: string;
    file: string;
    severity: Severity;
    points: number;
  }>;
  caps: string[];
  score: number;
  risk: RiskLevel;
}

export interface InspectReport {
  tool: "skill-preflight";
  version: string;
  target: string;
  resolvedPath: string;
  kind: TargetKind;
  scannedAt: string;
  durationMs: number;
  skills: Array<{ name: string; path: string }>;
  filesScanned: number;
  score: number;
  risk: RiskLevel;
  scoring: ScoreBreakdown;
  findings: Finding[];
  surfaces: ExecutableSurface[];
  summary: {
    critical: number;
    high: number;
    medium: number;
    info: number;
    total: number;
  };
}

export interface InspectOptions {
  target: string;
  skill?: string;
  fetchImpl?: typeof fetch;
  githubToken?: string;
  now?: () => Date;
}

export interface ResolvedTarget {
  kind: TargetKind;
  display: string;
  localPath: string;
  cleanup?: () => Promise<void>;
}
