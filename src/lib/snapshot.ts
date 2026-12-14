import type {
  AnalyzeResult,
  CommitItem,
  EstimateResult,
  PricingSettings,
  RepoInfo,
} from "@/lib/types";

/**
 * 一次完整分析的本地存档：报告、成果、统计、代码证据、估时报价参数与用户编辑内容。
 * 只保存结论与输入上下文，不保存 AI Key / 代码平台令牌。
 */
export interface AnalysisSnapshot {
  version: 1;
  savedAt: string;
  repoInput?: string;
  repo?: RepoInfo | null;
  branches?: string[];
  commits?: CommitItem[];
  selected?: string[];
  result: AnalyzeResult;
  analyzedCommits?: CommitItem[];
  reportOverride?: string | null;
  estimate?: EstimateResult | null;
  estimateHours?: Record<number, number>;
  pricing?: PricingSettings;
  rangeDays?: number;
  provider?: "github" | "gitlab";
  includeQuote?: boolean;
  includeDetails?: boolean;
}

export const SNAPSHOT_STORAGE_KEY = "c2v-analysis-snapshot";

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** 校验本地存档 / 导入文件的基本结构，避免把任意 JSON 直接灌进页面状态 */
export function isAnalysisSnapshot(value: unknown): value is AnalysisSnapshot {
  if (!isObject(value) || value.version !== 1) return false;
  const result = value.result;
  if (!isObject(result) || !Array.isArray(result.achievements)) return false;
  const report = result.report;
  return isObject(report) && Array.isArray(report.items);
}

export function parseSnapshot(text: string): AnalysisSnapshot | null {
  try {
    const data: unknown = JSON.parse(text);
    return isAnalysisSnapshot(data) ? data : null;
  } catch {
    return null;
  }
}

/** 自动保存到浏览器本地，容量不足等异常直接忽略，不影响主流程 */
export function saveSnapshotLocal(snapshot: AnalysisSnapshot): void {
  try {
    localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore
  }
}

export function loadSnapshotLocal(): AnalysisSnapshot | null {
  try {
    const text = localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    return text ? parseSnapshot(text) : null;
  } catch {
    return null;
  }
}

export function clearSnapshotLocal(): void {
  try {
    localStorage.removeItem(SNAPSHOT_STORAGE_KEY);
  } catch {
    // ignore
  }
}
