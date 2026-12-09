import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import type { Request, Response, NextFunction } from 'express';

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

if (!getApps().length) {
  const projectId = process.env.FIREBASE_PROJECT_ID || readBundledProjectId();
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;

  if (serviceAccountJson) {
    try {
      const parsed = JSON.parse(serviceAccountJson);
      initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || projectId,
      });
    } catch (err) {
      console.warn('Invalid FIREBASE_SERVICE_ACCOUNT_JSON, falling back to projectId config:', err);
      initializeApp({ projectId });
    }
  } else {
    initializeApp({ projectId });
  }
}

const adminAuth = getAuth();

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
    decoded = await adminAuth.verifyIdToken(token);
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
