import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

export interface DecodedIdToken {
  uid: string;
  sub: string;
  aud: string;
  iss: string;
  iat: number;
  exp: number;
  auth_time?: number;
  email?: string;
  email_verified?: boolean;
  name?: string;
  picture?: string;
  firebase?: {
    sign_in_provider?: string;
    identities?: Record<string, unknown>;
  };
  [key: string]: unknown;
}

function readBundledProjectId(): string {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (parsed && typeof parsed.projectId === 'string' && parsed.projectId.trim()) {
        return parsed.projectId.trim();
      }
    }
  } catch {
    // Fall back to default project ID
  }
  return 'anifine-f0be7';
}

function getFirebaseProjectId(): string {
  return process.env.FIREBASE_PROJECT_ID?.trim() || readBundledProjectId();
}

interface CertCache {
  certs: Record<string, string>;
  expiresAtMs: number;
}

let certCache: CertCache | null = null;
let inflightCertFetch: Promise<Record<string, string>> | null = null;

function parseMaxAgeSeconds(cacheControl: string | null): number {
  if (!cacheControl) return 300;
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (!match) return 300;
  const seconds = Number.parseInt(match[1], 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 300;
}

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && certCache && now < certCache.expiresAtMs) {
    return certCache.certs;
  }

  if (!forceRefresh && inflightCertFetch) {
    return inflightCertFetch;
  }

  const fetchPromise = (async () => {
    const res = await fetch(GOOGLE_SECURETOKEN_CERTS_URL, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    if (!res.ok) {
      throw new Error(`Failed to fetch Firebase public keys (HTTP ${res.status})`);
    }
    const certs = (await res.json()) as Record<string, string>;
    const maxAgeSec = parseMaxAgeSeconds(res.headers.get('cache-control'));
    certCache = {
      certs,
      expiresAtMs: Date.now() + maxAgeSec * 1000,
    };
    return certs;
  })();

  if (!forceRefresh) {
    inflightCertFetch = fetchPromise;
  }

  try {
    return await fetchPromise;
  } finally {
    if (!forceRefresh) {
      inflightCertFetch = null;
    }
  }
}

function decodeBase64UrlJson<T = Record<string, unknown>>(segment: string): T {
  const jsonText = Buffer.from(segment, 'base64url').toString('utf8');
  return JSON.parse(jsonText) as T;
}

async function verifyFirebaseIdToken(idToken: string): Promise<DecodedIdToken> {
  const parts = idToken.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    throw new Error('Malformed Firebase ID token.');
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown }>(headerB64);

  if (header.alg !== 'RS256') {
    throw new Error('Unsupported ID token signing algorithm.');
  }
  if (typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Missing ID token key identifier.');
  }

  let certs = await fetchGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error('Unknown Firebase signing key.');
  }

  const publicKey = crypto.createPublicKey(certPem);
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();

  const signatureValid = verifier.verify(publicKey, Buffer.from(signatureB64, 'base64url'));
  if (!signatureValid) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);
  const projectId = getFirebaseProjectId();
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;
  const nowSec = Math.floor(Date.now() / 1000);
  const clockSkewSec = 300;

  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase ID token has expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + clockSkewSec) {
    throw new Error('Firebase ID token issued-at time is invalid.');
  }
  if (
    payload.auth_time !== undefined &&
    (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + clockSkewSec)
  ) {
    throw new Error('Firebase ID token auth_time is invalid.');
  }
  if (payload.aud !== projectId) {
    throw new Error('Firebase ID token audience mismatch.');
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error('Firebase ID token issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    throw new Error('Firebase ID token subject is invalid.');
  }

  return {
    ...(payload as Record<string, unknown>),
    uid: payload.sub,
    sub: payload.sub,
    aud: payload.aud,
    iss: payload.iss,
    iat: payload.iat,
    exp: payload.exp,
    auth_time: typeof payload.auth_time === 'number' ? payload.auth_time : undefined,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    email_verified: Boolean(payload.email_verified),
  };
}

export class AuthVerificationError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function verifyBearerToken(authHeader: string | null | undefined): Promise<DecodedIdToken> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AuthVerificationError(401, 'Authentication required. Please sign in to continue.');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new AuthVerificationError(401, 'Invalid authentication token.');
  }

  let decoded: DecodedIdToken;
  try {
    decoded = await verifyFirebaseIdToken(token);
  } catch (err) {
    console.error('Token verification failed:', err instanceof Error ? err.message : err);
    throw new AuthVerificationError(401, 'Your session has expired. Please sign in again.');
  }

  if (!decoded.email_verified) {
    throw new AuthVerificationError(
      403,
      'Please verify your email address before running evaluations.',
      'EMAIL_NOT_VERIFIED'
    );
  }

  return decoded;
}

export interface AuthenticatedRequest extends Request {
  user?: DecodedIdToken;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    req.user = await verifyBearerToken(req.headers.authorization);
    next();
  } catch (err) {
    if (err instanceof AuthVerificationError) {
      res.status(err.status).json({
        error: err.message,
        ...(err.code ? { code: err.code } : {}),
      });
      return;
    }
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
  }
}
