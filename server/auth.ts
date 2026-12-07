import type { Request, Response, NextFunction } from 'express';
import { getApps, getApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
}

function loadFirebaseProjectId(): string {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  if (!parsed.projectId) {
    throw new Error('Missing projectId in firebase-applet-config.json');
  }
  return parsed.projectId;
}

const projectId = loadFirebaseProjectId();
const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId });

export interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
  emailVerified?: boolean;
  isAdmin?: boolean;
}

const PRIMARY_ADMIN_EMAIL = 'joniousali@gmail.com';

export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Empty authentication token.' });
    return;
  }

  try {
    // verifyIdToken without checkRevoked requires no IAM and works across Starter Tier projects
    const decoded = await getAuth(adminApp).verifyIdToken(token);
    req.authUid = decoded.uid;
    req.authEmail = decoded.email;
    req.emailVerified = decoded.email_verified === true;
    req.isAdmin =
      decoded.email_verified === true &&
      (decoded.email === PRIMARY_ADMIN_EMAIL || decoded.admin === true);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

export function requireVerifiedEmail(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUid || !req.emailVerified) {
    res.status(403).json({
      error: 'Please verify your email address before using AI endpoints.',
    });
    return;
  }
  next();
}

export function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUid || !req.isAdmin) {
    res.status(403).json({ error: 'Administrator privileges required.' });
    return;
  }
  next();
}
