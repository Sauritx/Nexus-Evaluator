import type { UsageLimitsConfig } from '../src/shared/types.ts';

function parsePositiveInt(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const parsed = Number.parseInt(val, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const USAGE_LIMITS: UsageLimitsConfig = {
  subjectiveMonthlyLimit: null,
  omrMonthlyLimit: null,
  unlimited: true,
  maxSubjectivePages: parsePositiveInt(process.env.NEXUS_MAX_SUBJECTIVE_PAGES, 50),
  maxOmrPages: parsePositiveInt(process.env.NEXUS_MAX_OMR_PAGES, 5),
  maxFileSizeBytes: parsePositiveInt(process.env.NEXUS_MAX_FILE_SIZE_MB, 20) * 1024 * 1024,
};

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
]);

export const RATE_LIMIT_WINDOW_MS = 60_000;
export const RATE_LIMIT_MAX_REQUESTS = 120;
