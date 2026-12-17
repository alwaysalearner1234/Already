export interface QuotaStatus {
  visitorUsed: number;
  visitorLimit: number;
  visitorRemaining: number;
  dayUsed: number;
  dayLimit: number;
  dayRemaining: number;
  resetAtUtc: string;
}

interface DayCounters {
  dayKey: string;
  totalChanges: number;
  byVisitor: Map<string, number>;
  byIp: Map<string, number>;
  totalSpeculations: number;
  specByVisitor: Map<string, number>;
  specByIp: Map<string, number>;
}

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function getUtcDayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

function getNextUtcMidnightIso(now = new Date()): string {
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0));
  return next.toISOString();
}

let state: DayCounters = {
  dayKey: getUtcDayKey(),
  totalChanges: 0,
  byVisitor: new Map(),
  byIp: new Map(),
  totalSpeculations: 0,
  specByVisitor: new Map(),
  specByIp: new Map(),
};

function rollDayIfNeeded(): void {
  const today = getUtcDayKey();
  if (state.dayKey !== today) {
    state = {
      dayKey: today,
      totalChanges: 0,
      byVisitor: new Map(),
      byIp: new Map(),
      totalSpeculations: 0,
      specByVisitor: new Map(),
      specByIp: new Map(),
    };
  }
}

export function getLimitsConfig() {
  const limitPerVisitor = parsePositiveInt(process.env.LIMIT_PER_VISITOR, 10);
  const limitPerIp = parsePositiveInt(process.env.LIMIT_PER_IP, 30);
  const limitPerDay = parsePositiveInt(process.env.LIMIT_PER_DAY, 300);

  return {
    limitPerVisitor,
    limitPerIp,
    limitPerDay,
    specPerVisitor: Math.max(limitPerVisitor * 3, 25),
    specPerIp: Math.max(limitPerIp * 3, 75),
    specPerDay: Math.max(limitPerDay * 3, 600),
  };
}

export function getQuotaStatus(visitorId: string, ip: string): QuotaStatus {
  rollDayIfNeeded();
  const cfg = getLimitsConfig();
  const visitorUsed = state.byVisitor.get(visitorId) ?? 0;
  const ipUsed = state.byIp.get(ip) ?? 0;
  const visitorRemaining = Math.max(0, Math.min(cfg.limitPerVisitor - visitorUsed, cfg.limitPerIp - ipUsed));
  const dayRemaining = Math.max(0, cfg.limitPerDay - state.totalChanges);

  return {
    visitorUsed,
    visitorLimit: cfg.limitPerVisitor,
    visitorRemaining: Math.min(visitorRemaining, dayRemaining),
    dayUsed: state.totalChanges,
    dayLimit: cfg.limitPerDay,
    dayRemaining,
    resetAtUtc: getNextUtcMidnightIso(),
  };
}

export function consumeChangeQuota(
  visitorId: string,
  ip: string,
): { allowed: true; quota: QuotaStatus } | { allowed: false; reason: string; quota: QuotaStatus } {
  rollDayIfNeeded();
  const cfg = getLimitsConfig();
  const visitorUsed = state.byVisitor.get(visitorId) ?? 0;
  const ipUsed = state.byIp.get(ip) ?? 0;

  if (state.totalChanges >= cfg.limitPerDay) {
    return {
      allowed: false,
      reason: 'Daily studio capacity reached. Limits reset at midnight UTC.',
      quota: getQuotaStatus(visitorId, ip),
    };
  }
  if (visitorUsed >= cfg.limitPerVisitor) {
    return {
      allowed: false,
      reason: `You have reached the daily limit of ${cfg.limitPerVisitor} changes per visitor. Limits reset at midnight UTC.`,
      quota: getQuotaStatus(visitorId, ip),
    };
  }
  if (ipUsed >= cfg.limitPerIp) {
    return {
      allowed: false,
      reason: 'Daily request cap for this network reached. Limits reset at midnight UTC.',
      quota: getQuotaStatus(visitorId, ip),
    };
  }

  state.totalChanges += 1;
  state.byVisitor.set(visitorId, visitorUsed + 1);
  state.byIp.set(ip, ipUsed + 1);

  return {
    allowed: true,
    quota: getQuotaStatus(visitorId, ip),
  };
}

export function consumeSpeculationQuota(
  visitorId: string,
  ip: string,
): { allowed: true } | { allowed: false; reason: string } {
  rollDayIfNeeded();
  const cfg = getLimitsConfig();
  const visitorUsed = state.specByVisitor.get(visitorId) ?? 0;
  const ipUsed = state.specByIp.get(ip) ?? 0;

  if (state.totalSpeculations >= cfg.specPerDay || visitorUsed >= cfg.specPerVisitor || ipUsed >= cfg.specPerIp) {
    return {
      allowed: false,
      reason: 'Background prediction budget reached for today.',
    };
  }

  state.totalSpeculations += 1;
  state.specByVisitor.set(visitorId, visitorUsed + 1);
  state.specByIp.set(ip, ipUsed + 1);
  return { allowed: true };
}
