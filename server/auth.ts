import crypto from 'crypto';
import type { Request, Response, NextFunction } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import type { UserProfile, UserRole } from '../src/shared/domain.ts';
import { getStore } from './store.ts';

const SECRET = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
  ? process.env.SESSION_SECRET
  : crypto.randomBytes(32).toString('hex');

function getFirebaseProjectId(): string | null {
  const pid = (process.env.VITE_FIREBASE_PROJECT_ID ?? '').trim();
  return pid || null;
}

async function verifyFirebaseBearerToken(token: string): Promise<UserProfile | null> {
  const projectId = getFirebaseProjectId();
  if (!projectId) return null;
  try {
    const adminApp = getApps().length > 0 ? getApp() : initializeApp({ projectId });
    const decoded = await getAdminAuth(adminApp).verifyIdToken(token);
    if (!decoded.uid || decoded.email_verified !== true) {
      return null;
    }
    const email = String(decoded.email || '');
    const isAdminEmail = email.toLowerCase() === 'satendra839297@gmail.com';
    return {
      id: decoded.uid,
      name: String(decoded.name || email || 'Authenticated User'),
      email,
      role: isAdminEmail ? 'admin' : 'donor',
      is_demo: false,
      created_at: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export interface TokenPayload {
  uid: string;
  role: UserRole;
  iat: number;
  exp: number;
}

export function signToken(user: UserProfile): string {
  const payload: TokenPayload = {
    uid: user.id,
    role: user.role,
    iat: Date.now(),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const [encoded, sig] = token.split('.');
    if (!encoded || !sig) return null;
    const expectedSig = crypto.createHmac('sha256', SECRET).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!payload.uid || !payload.role || typeof payload.exp !== 'number' || payload.exp < Date.now()) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  authUser?: UserProfile;
}

export async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (payload) {
    const store = getStore();
    const user = store.users.find((u) => u.id === payload.uid);
    if (!user) {
      res.status(401).json({ error: 'Account not found.' });
      return;
    }
    req.authUser = user;
    next();
    return;
  }

  const fbUser = await verifyFirebaseBearerToken(token);
  if (fbUser) {
    req.authUser = fbUser;
    next();
    return;
  }

  res.status(401).json({ error: 'Invalid or expired session token. Please sign in again.' });
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${roles.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
