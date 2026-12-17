export interface Telemetry {
  model: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  source: 'starter' | 'live' | 'prebuilt';
}

export interface QuotaInfo {
  visitorUsed: number;
  visitorLimit: number;
  visitorRemaining: number;
  dayUsed: number;
  dayLimit: number;
  dayRemaining: number;
  resetAtUtc: string;
}

export interface AppVersion {
  id: string;
  index: number;
  title: string;
  summary: string;
  prompt: string;
  html: string;
  createdAt: string;
  telemetry: Telemetry;
}

export type CandidateStatus = 'idle' | 'predicting' | 'building' | 'ready' | 'error';

export interface SpeculativeCandidate {
  slot: 0 | 1;
  baseVersionId: string;
  status: CandidateStatus;
  title: string;
  prompt: string;
  summary?: string;
  html?: string;
  telemetry?: Omit<Telemetry, 'source'>;
  error?: string;
}

export type ViewMode = 'preview' | 'code' | 'diff';
export type ViewportSize = 'desktop' | 'tablet' | 'mobile';
