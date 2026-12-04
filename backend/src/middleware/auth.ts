import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface AuthRequest extends Request {
  user?: { id: string; email: string; username: string };
}

export function authMiddleware(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  // Read token from httpOnly cookie first, fallback to Authorization header
  let token: string | undefined;

  if (req.cookies?.token) {
    token = req.cookies.token;
  } else {
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }
  }

  if (!token) {
    // No token (e.g. the access-token cookie expired and was dropped). This is
    // a recoverable "needs refresh" state, not a hard auth failure — tag it so
    // the client interceptor transparently refreshes instead of logging out.
    res.status(401).json({ error: 'No token provided', code: 'token_expired' });
    return;
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as {
      id: string;
      email: string;
      username: string;
    };
    req.user = decoded;
    next();
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      res.status(401).json({ error: 'Token expired', code: 'token_expired' });
      return;
    }

    res.status(401).json({ error: 'Invalid token', code: 'token_invalid' });
  }
}
