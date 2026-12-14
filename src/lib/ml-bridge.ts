import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export type MlModelType =
  | 'anomaly_detection'
  | 'clustering'
  | 'navigation_prediction'
  | 'ux_friction'
  | 'conversion_prediction'
  | 'traffic_forecasting';

export const ML_MODEL_TYPES: MlModelType[] = [
  'anomaly_detection',
  'clustering',
  'navigation_prediction',
  'ux_friction',
  'conversion_prediction',
  'traffic_forecasting',
];

export interface MlHistoricalComparison {
  feature: string;
  label: string;
  session_value: number;
  baseline_median: number;
  baseline_p95: number;
  z_score: number;
  ratio_vs_median: number;
  exceeds_p95: boolean;
}

export interface MlPatternSummary {
  type:
    | 'rapid_automation'
    | 'navigation_loop'
    | 'repeated_action'
    | 'rare_sequence'
    | 'recorded_errors'
    | 'prolonged_session'
    | string;
  label: string;
  severity: 'high' | 'medium' | 'low' | string;
  detail: string;
  steps?: number[];
  nodes?: string[];
  transitions?: string[];
  sequences?: string[];
  unseen_trigrams?: number;
}

export interface MlModelHealth {
  model_type: string;
  display_name: string;
  algorithm: string;
  health: 'healthy' | 'preliminary' | 'stale' | 'untrained' | string;
  status: string;
  model_version?: string | null;
  version_number?: number | null;
  sample_count: number;
  min_required_samples: number;
  recommended_min_samples: number;
  is_preliminary: boolean;
  trained_at?: string | null;
  age_days?: number | null;
  training_duration_ms?: number | null;
  inference_latency_ms?: number | null;
  artifact_size_bytes?: number | null;
  history_count: number;
  warnings: string[];
}

export interface MlModelHistoryEntry {
  model_type: string;
  model_version?: string;
  version_number?: number;
  sample_count?: number;
  training_duration_ms?: number;
  artifact_size_bytes?: number;
  trained_at?: string;
  is_preliminary?: boolean;
  metrics?: Record<string, unknown>;
}

export interface MlModelMetadata {
  status: 'trained' | 'untrained' | 'insufficient_data' | 'unavailable' | 'error';
  website_id: string;
  model_type?: MlModelType | string;
  display_name?: string;
  algorithm?: string;
  description?: string;
  limitations?: string;
  default_config?: Record<string, unknown>;
  model_version?: string;
  version_number?: number;
  feature_schema_version?: string;
  feature_names?: string[];
  contamination?: number;
  random_state?: number;
  sample_count?: number;
  min_required_samples?: number;
  recommended_min_samples?: number;
  is_preliminary?: boolean;
  preliminary_warning?: string | null;
  training_duration_ms?: number;
  inference_latency_ms?: number;
  artifact_size_bytes?: number;
  trained_at?: string;
  message?: string;
  baseline_stats?: Record<
    string,
    {
      median: number;
      mean: number;
      std: number;
      p90: number;
      p95: number;
      p10?: number;
      min?: number;
      max?: number;
    }
  >;
  training_summary?: Record<string, unknown>;
  evaluation_metrics?: Record<string, unknown>;
  history?: MlModelHistoryEntry[];
}

export interface MlPrediction {
  session_id: string;
  website_id: string;
  model_type?: string;
  model_version: string;
  anomaly_score: number;
  classification: 'normal' | 'unusual';
  observations: string[];
  features: Record<string, number>;
  historical_comparison?: MlHistoricalComparison[];
  anomalous_patterns?: MlPatternSummary[];
  diagnostics?: Record<string, unknown>;
  analyzed_at: string;
}

export interface MlEvaluationMetrics {
  precision: number;
  recall: number;
  f1_score: number;
  roc_auc: number;
  false_positive_rate: number;
  confusion_matrix: { tn: number; fp: number; fn: number; tp: number };
  training_duration_ms?: number;
  inference_latency_ms?: number;
  artifact_size_bytes?: number;
}

export interface MlEvaluationReport {
  benchmark_type: string;
  is_synthetic: boolean;
  seed: number;
  train_samples: number;
  test_samples: number;
  test_normal_count: number;
  test_unusual_count: number;
  isolation_forest: MlEvaluationMetrics;
  statistical_baseline: MlEvaluationMetrics;
}

export interface MlSessionInput {
  sessionId: string;
  events: Array<{
    createdAt: string | Date;
    urlPath: string;
    eventType: number;
    eventName?: string | null;
  }>;
}

export function resolveMlRuntimeRoot(startDir = process.cwd()): {
  cwd: string;
  pythonBin: string;
} {
  const dirs = [
    startDir,
    path.resolve(startDir, '..'),
    path.resolve(startDir, '..', '..'),
    path.resolve(startDir, '..', '..', '..'),
  ];

  for (const dir of dirs) {
    const winPy = path.join(dir, '.venv', 'Scripts', 'python.exe');
    const posixPy = path.join(dir, '.venv', 'bin', 'python');
    const hasMl = fs.existsSync(path.join(dir, 'ml', 'cli.py'));
    if (hasMl && fs.existsSync(winPy)) {
      return { cwd: dir, pythonBin: winPy };
    }
    if (hasMl && fs.existsSync(posixPy)) {
      return { cwd: dir, pythonBin: posixPy };
    }
  }

  for (const dir of dirs) {
    if (fs.existsSync(path.join(dir, 'ml', 'cli.py'))) {
      return { cwd: dir, pythonBin: 'python' };
    }
  }

  return { cwd: startDir, pythonBin: 'python' };
}

export function resolvePythonExecutable(cwd = process.cwd()): string {
  return resolveMlRuntimeRoot(cwd).pythonBin;
}

function sanitizePathPart(value: string): string {
  return String(value || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

function readModelMetadataFast(
  cwd: string,
  websiteId: string,
  modelType: MlModelType | string = 'anomaly_detection',
): MlModelMetadata | null {
  const safeId = sanitizePathPart(websiteId);
  const safeType = sanitizePathPart(modelType || 'anomaly_detection');
  if (!safeId || !safeType) return null;

  const scopedMetaPath = path.join(cwd, 'ml', 'artifacts', safeId, safeType, 'metadata.json');
  const legacyMetaPath = path.join(cwd, 'ml', 'artifacts', safeId, 'metadata.json');
  const targetPath = fs.existsSync(scopedMetaPath)
    ? scopedMetaPath
    : safeType === 'anomaly_detection' && fs.existsSync(legacyMetaPath)
      ? legacyMetaPath
      : null;

  if (!targetPath) {
    return {
      status: 'untrained',
      model_type: safeType,
      website_id: websiteId,
      feature_schema_version: '1.0.0',
      min_required_samples: 15,
      recommended_min_samples: 50,
    };
  }

  try {
    const raw = fs.readFileSync(targetPath, 'utf8');
    return JSON.parse(raw) as MlModelMetadata;
  } catch {
    return null;
  }
}

export function readModelHistoryFast(
  cwd: string,
  websiteId: string,
  modelType: MlModelType | string = 'anomaly_detection',
): MlModelHistoryEntry[] {
  const safeId = sanitizePathPart(websiteId);
  const safeType = sanitizePathPart(modelType || 'anomaly_detection');
  if (!safeId || !safeType) return [];
  const histPath = path.join(cwd, 'ml', 'artifacts', safeId, safeType, 'history.json');
  if (!fs.existsSync(histPath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(histPath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function runMlCli<T = Record<string, unknown>>(
  payload: Record<string, unknown>,
  options?: { timeoutMs?: number; cwd?: string },
): Promise<T> {
  const runtime = resolveMlRuntimeRoot(options?.cwd ?? process.cwd());
  const cwd = runtime.cwd;
  if (payload?.action === 'status' && typeof payload?.websiteId === 'string') {
    const modelType =
      typeof payload?.modelType === 'string' ? payload.modelType : 'anomaly_detection';
    const fastMeta = readModelMetadataFast(cwd, payload.websiteId, modelType);
    if (fastMeta) {
      return fastMeta as T;
    }
  }
  const timeoutMs = options?.timeoutMs ?? 30000;
  const pythonBin = runtime.pythonBin;

  return new Promise((resolve, reject) => {
    const child = spawn(pythonBin, ['-m', 'ml.cli'], {
      cwd,
      windowsHide: true,
      env: {
        ...process.env,
        PYTHONUNBUFFERED: '1',
      },
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill();
        reject(new Error(`ML CLI timed out after ${timeoutMs}ms`));
      }
    }, timeoutMs);

    child.stdout.on('data', chunk => {
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', chunk => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', err => {
      clearTimeout(timer);
      if (!settled) {
        settled = true;
        resolve({
          status: 'unavailable',
          message: `Python ML runtime unavailable: ${err.message}`,
        } as T);
      }
    });

    child.on('close', code => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;

      try {
        const parsed = JSON.parse(stdout || '{}');
        if (code !== 0 && parsed?.status !== 'error') {
          resolve({
            status: 'unavailable',
            message: stderr.trim() || `ML CLI exited with code ${code}`,
          } as T);
          return;
        }
        resolve(parsed as T);
      } catch {
        resolve({
          status: 'unavailable',
          message:
            stderr.trim() ||
            `Invalid JSON output from ML CLI (exit ${code}): ${stdout.slice(0, 200)}`,
        } as T);
      }
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}
