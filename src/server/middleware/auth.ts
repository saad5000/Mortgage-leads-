import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { prisma } from '../index';
import { CustomError } from './errorHandler';
import { logger } from '../utils/logger';

// Extend Express Request interface to include user
declare global {
  namespace Express {
    interface Request {
      user?: any;
      token?: string;
    }
  }
}

export interface JWTPayload {
  userId: string;
  email: string;
  role: string;
  iat: number;
  exp: number;
}

// Verify JWT token
export const verifyToken = (token: string): JWTPayload => {
  try {
    const decoded = jwt.verify(token, process.env['JWT_SECRET']!) as JWTPayload;
    return decoded;
  } catch (error) {
    throw new CustomError('Invalid or expired token', 401);
  }
};

// Authentication middleware
export const authMiddleware = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new CustomError('Access token required', 401);
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    req.token = token;

    // Verify token
    const decoded = verifyToken(token);

    // Get user from database
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
      },
    });

    if (!user) {
      throw new CustomError('User not found', 401);
    }

    if (!user.isActive) {
      throw new CustomError('User account is deactivated', 401);
    }

    // Add user to request object
    req.user = user;

    next();
  } catch (error) {
    logger.error('Authentication error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      url: req.originalUrl,
      ip: req.ip,
    });
    next(error);
  }
};

// Role-based authorization middleware
export const requireRole = (roles: string[]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new CustomError('Authentication required', 401));
    }

    if (!roles.includes(req.user.role)) {
      return next(new CustomError('Insufficient permissions', 403));
    }

    next();
  };
};

// Admin-only middleware
export const requireAdmin = requireRole(['ADMIN']);

// Agent or Admin middleware
export const requireAgentOrAdmin = requireRole(['AGENT', 'ADMIN', 'MANAGER']);

// Optional authentication middleware (doesn't fail if no token)
export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next(); // Continue without authentication
    }

    const token = authHeader.substring(7);
    req.token = token;

    const decoded = verifyToken(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
      },
    });

    if (user && user.isActive) {
      req.user = user;
    }

    next();
  } catch (error) {
    // Log error but don't fail the request
    logger.warn('Optional authentication failed:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      url: req.originalUrl,
    });
    next();
  }
};

// Session validation middleware
export const validateSession = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      return next(new CustomError('Authentication required', 401));
    }

    // Check if session exists and is valid
    const session = await prisma.session.findFirst({
      where: {
        userId: req.user.id,
        expiresAt: {
          gt: new Date(),
        },
      },
    });

    if (!session) {
      return next(new CustomError('Session expired', 401));
    }

    // Update last activity
    await prisma.session.update({
      where: { id: session.id },
      data: { lastActivity: new Date() },
    });

    next();
  } catch (error) {
    logger.error('Session validation error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId: req.user?.id,
    });
    next(error);
  }
};

// Lead ownership middleware
export const requireLeadOwnership = async (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      return next(new CustomError('Authentication required', 401));
    }

    const leadId = req.params['leadId'] || req.body['leadId'];
    
    if (!leadId) {
      return next(new CustomError('Lead ID required', 400));
    }

    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: { assignedAgentId: true },
    });

    if (!lead) {
      return next(new CustomError('Lead not found', 404));
    }

    // Admin can access all leads
    if (req.user.role === 'ADMIN') {
      return next();
    }

    // Agent can only access assigned leads
    if (lead.assignedAgentId !== req.user.id) {
      return next(new CustomError('Access denied to this lead', 403));
    }

    next();
  } catch (error) {
    logger.error('Lead ownership validation error:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId: req.user?.id,
      leadId: req.params['leadId'],
    });
    next(error);
  }
};

// Generate JWT token
export const generateToken = (_payload: Omit<JWTPayload, 'iat' | 'exp'>): string => {
  // TODO: Fix JWT signing
  return 'temp_token';
};

// Generate refresh token
export const generateRefreshToken = (_userId: string): string => {
  // TODO: Fix JWT signing
  return 'temp_refresh_token';
}; 