import fs from 'fs';
import path from 'path';
import { USAGE_LIMITS, RATE_LIMIT_WINDOW_MS, RATE_LIMIT_MAX_REQUESTS } from './config.ts';
import type { EvaluationType, UsageSummary } from '../src/shared/types.ts';

interface UserMonthRecord {
  subjectiveUsed: number;
  omrUsed: number;
}

type StoreData = Record<string, UserMonthRecord>;

const STORE_PATH = path.resolve('/tmp', 'nexus-evaluator-usage.json');
const rateWindow = new Map<string, { count: number; resetAt: number }>();

export function getCurrentMonthKey(): string {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function readStore(): StoreData {
  try {
    if (!fs.existsSync(STORE_PATH)) return {};
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return typeof parsed === 'object' && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(data: StoreData): void {
  try {
    fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to persist usage counter:', err);
  }
}

export function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const entry = rateWindow.get(uid);
  if (!entry || entry.resetAt <= now) {
    rateWindow.set(uid, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function getUserUsage(uid: string): UsageSummary {
  const monthKey = getCurrentMonthKey();
  const key = `${uid}_${monthKey}`;
  const store = readStore();
  const record = store[key] ?? { subjectiveUsed: 0, omrUsed: 0 };
  return {
    monthKey,
    subjectiveUsed: record.subjectiveUsed,
    omrUsed: record.omrUsed,
    limits: USAGE_LIMITS,
  };
}

export function assertWithinQuota(uid: string, _type: EvaluationType): { allowed: boolean; usage: UsageSummary; message?: string } {
  const usage = getUserUsage(uid);
  return { allowed: true, usage };
}

export function incrementUserUsage(uid: string, type: EvaluationType): UsageSummary {
  const monthKey = getCurrentMonthKey();
  const key = `${uid}_${monthKey}`;
  const store = readStore();
  const existing = store[key] ?? { subjectiveUsed: 0, omrUsed: 0 };
  const updated: UserMonthRecord = {
    subjectiveUsed: existing.subjectiveUsed + (type === 'subjective' ? 1 : 0),
    omrUsed: existing.omrUsed + (type === 'omr' ? 1 : 0),
  };
  store[key] = updated;
  writeStore(store);
  return {
    monthKey,
    subjectiveUsed: updated.subjectiveUsed,
    omrUsed: updated.omrUsed,
    limits: USAGE_LIMITS,
  };
}

export function syncFloorUsage(uid: string, clientSubjectiveUsed: number, clientOmrUsed: number): UsageSummary {
  const monthKey = getCurrentMonthKey();
  const key = `${uid}_${monthKey}`;
  const store = readStore();
  const existing = store[key] ?? { subjectiveUsed: 0, omrUsed: 0 };
  const updated: UserMonthRecord = {
    subjectiveUsed: Math.max(existing.subjectiveUsed, Math.max(0, Math.floor(clientSubjectiveUsed))),
    omrUsed: Math.max(existing.omrUsed, Math.max(0, Math.floor(clientOmrUsed))),
  };
  store[key] = updated;
  writeStore(store);
  return {
    monthKey,
    subjectiveUsed: updated.subjectiveUsed,
    omrUsed: updated.omrUsed,
    limits: USAGE_LIMITS,
  };
}
