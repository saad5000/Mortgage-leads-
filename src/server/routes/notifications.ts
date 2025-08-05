import { Router } from 'express';
import { requireAgentOrAdmin } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { prisma } from '../index';

const router = Router();

// Get notifications with filtering and pagination
router.get('/', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const {
    page = '1',
    limit = '20',
    type,
    channel,
    status,
    startDate,
    endDate
  } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  // Build where clause
  const whereClause: any = {};

  if (type) whereClause.type = type;
  if (channel) whereClause.channel = channel;
  if (status) whereClause.status = status;

  // Date range filter
  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate as string);
    if (endDate) whereClause.createdAt.lte = new Date(endDate as string);
  }

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.userId = req.user.id;
  }

  // Get notifications
  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limitNum
    }),
    prisma.notification.count({ where: whereClause })
  ]);

  res.json({
    success: true,
    data: {
      notifications,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    }
  });
}));

// Get notification statistics
router.get('/stats', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const whereClause: any = {};
  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate as string);
    if (endDate) whereClause.createdAt.lte = new Date(endDate as string);
  }

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.userId = req.user.id;
  }

  const [
    totalNotifications,
    typeStats,
    channelStats,
    statusStats
  ] = await Promise.all([
    prisma.notification.count({ where: whereClause }),
    prisma.notification.groupBy({
      by: ['type'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.notification.groupBy({
      by: ['channel'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.notification.groupBy({
      by: ['status'],
      where: whereClause,
      _count: { id: true }
    })
  ]);

  res.json({
    success: true,
    data: {
      totalNotifications,
      typeStats,
      channelStats,
      statusStats
    }
  });
}));

export default router; 