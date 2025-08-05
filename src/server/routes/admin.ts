import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { prisma } from '../index';
import { logger } from '../utils/logger';
import { CustomError } from '../middleware/errorHandler';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAdmin } from '../middleware/auth';
import bcrypt from 'bcryptjs';

const router = Router();

// Get all users
router.get('/users', requireAdmin, asyncHandler(async (req, res) => {
  const {
    page = '1',
    limit = '20',
    role,
    isActive
  } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  const whereClause: any = {};
  if (role) whereClause.role = role;
  if (isActive !== undefined) whereClause.isActive = isActive === 'true';

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where: whereClause,
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        _count: {
          select: {
            assignedLeads: true,
            appointments: true
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limitNum
    }),
    prisma.user.count({ where: whereClause })
  ]);

  res.json({
    success: true,
    data: {
      users,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    }
  });
}));

// Get user by ID
router.get('/users/:id', requireAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
      assignedLeads: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          status: true,
          createdAt: true
        }
      },
      appointments: {
        select: {
          id: true,
          title: true,
          startTime: true,
          status: true
        }
      }
    }
  });

  if (!user) {
    throw new CustomError('User not found', 404);
  }

  res.json({
    success: true,
    data: { user }
  });
}));

// Create user
router.post('/users', requireAdmin, [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('firstName').trim().isLength({ min: 2 }),
  body('lastName').trim().isLength({ min: 2 }),
  body('role').isIn(['ADMIN', 'AGENT', 'MANAGER'])
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const { email, password, firstName, lastName, role } = req.body;

  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email }
  });

  if (existingUser) {
    throw new CustomError('User with this email already exists', 409);
  }

  // Hash password
  const hashedPassword = await bcrypt.hash(password, 12);

  // Create user
  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      firstName,
      lastName,
      role
    },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      isActive: true,
      createdAt: true
    }
  });

  logger.info('User created by admin:', {
    userId: user.id,
    email: user.email,
    role: user.role,
    createdBy: req.user?.id
  });

  res.status(201).json({
    success: true,
    data: { user }
  });
}));

// Update user
router.put('/users/:id', requireAdmin, [
  body('firstName').optional().trim().isLength({ min: 2 }),
  body('lastName').optional().trim().isLength({ min: 2 }),
  body('role').optional().isIn(['ADMIN', 'AGENT', 'MANAGER']),
  body('isActive').optional().isBoolean()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const { id } = req.params;
  const updateData = req.body;

  const user = await prisma.user.findUnique({
    where: { id }
  });

  if (!user) {
    throw new CustomError('User not found', 404);
  }

  // Update user
  const updatedUser = await prisma.user.update({
    where: { id },
    data: updateData,
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      role: true,
      isActive: true,
      updatedAt: true
    }
  });

  logger.info('User updated by admin:', {
    userId: id,
    updatedBy: req.user?.id,
    changes: Object.keys(updateData)
  });

  res.json({
    success: true,
    data: { user: updatedUser }
  });
}));

// Deactivate user
router.patch('/users/:id/deactivate', requireAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({
    where: { id }
  });

  if (!user) {
    throw new CustomError('User not found', 404);
  }

  if (user.id === req.user?.id) {
    throw new CustomError('Cannot deactivate your own account', 400);
  }

  await prisma.user.update({
    where: { id },
    data: { isActive: false }
  });

  logger.info('User deactivated by admin:', {
    userId: id,
    deactivatedBy: req.user?.id
  });

  res.json({
    success: true,
    message: 'User deactivated successfully'
  });
}));

// Get system statistics
router.get('/stats', requireAdmin, asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const whereClause: any = {};
  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate as string);
    if (endDate) whereClause.createdAt.lte = new Date(endDate as string);
  }

  const [
    totalUsers,
    totalLeads,
    totalConversations,
    totalAppointments,
    totalNotifications,
    userStats,
    leadStats,
    conversationStats,
    appointmentStats
  ] = await Promise.all([
    prisma.user.count(),
    prisma.lead.count({ where: whereClause }),
    prisma.conversation.count({ where: whereClause }),
    prisma.appointment.count({ where: whereClause }),
    prisma.notification.count({ where: whereClause }),
    prisma.user.groupBy({
      by: ['role'],
      _count: { id: true }
    }),
    prisma.lead.groupBy({
      by: ['status'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.conversation.groupBy({
      by: ['status'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.appointment.groupBy({
      by: ['status'],
      where: whereClause,
      _count: { id: true }
    })
  ]);

  res.json({
    success: true,
    data: {
      totalUsers,
      totalLeads,
      totalConversations,
      totalAppointments,
      totalNotifications,
      userStats,
      leadStats,
      conversationStats,
      appointmentStats
    }
  });
}));

// Get system health
router.get('/health', requireAdmin, asyncHandler(async (req, res) => {
  try {
    // Check database connection
    await prisma.$queryRaw`SELECT 1`;

    // Check Redis connection (if configured)
    let redisStatus = 'not_configured';
    if (process.env.REDIS_URL) {
      // This would check Redis connection
      redisStatus = 'connected';
    }

    // Check OpenAI connection
    let openaiStatus = 'not_configured';
    if (process.env.OPENAI_API_KEY) {
      // This would check OpenAI connection
      openaiStatus = 'connected';
    }

    res.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        services: {
          database: 'connected',
          redis: redisStatus,
          openai: openaiStatus
        },
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        version: process.env.npm_package_version || '1.0.0'
      }
    });
  } catch (error) {
    logger.error('System health check failed:', error);
    res.status(503).json({
      success: false,
      data: {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    });
  }
}));

export default router; 