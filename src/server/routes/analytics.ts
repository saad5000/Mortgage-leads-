import { Router } from 'express';
import { requireAgentOrAdmin } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';
import { prisma } from '../index';

const router = Router();

// Get analytics overview
router.get('/overview', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const whereClause: any = {};
  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate as string);
    if (endDate) whereClause.createdAt.lte = new Date(endDate as string);
  }

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.OR = [
      { userId: req.user.id },
      { lead: { assignedAgentId: req.user.id } }
    ];
  }

  const [
    totalEvents,
    eventTypeStats,
    dailyStats,
    leadStats,
    conversationStats,
    appointmentStats
  ] = await Promise.all([
    prisma.analytics.count({ where: whereClause }),
    prisma.analytics.groupBy({
      by: ['eventType'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.analytics.groupBy({
      by: ['createdAt'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.lead.count({
      where: req.user?.role === 'AGENT' ? { assignedAgentId: req.user.id } : {}
    }),
    prisma.conversation.count({
      where: req.user?.role === 'AGENT' ? {
        lead: { assignedAgentId: req.user.id }
      } : {}
    }),
    prisma.appointment.count({
      where: req.user?.role === 'AGENT' ? { agentId: req.user.id } : {}
    })
  ]);

  res.json({
    success: true,
    data: {
      totalEvents,
      eventTypeStats,
      dailyStats,
      leadStats,
      conversationStats,
      appointmentStats
    }
  });
}));

// Get event analytics
router.get('/events', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const {
    page = '1',
    limit = '50',
    eventType,
    startDate,
    endDate
  } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  const whereClause: any = {};

  if (eventType) whereClause.eventType = eventType;
  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate as string);
    if (endDate) whereClause.createdAt.lte = new Date(endDate as string);
  }

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.OR = [
      { userId: req.user.id },
      { lead: { assignedAgentId: req.user.id } }
    ];
  }

  const [events, total] = await Promise.all([
    prisma.analytics.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limitNum
    }),
    prisma.analytics.count({ where: whereClause })
  ]);

  res.json({
    success: true,
    data: {
      events,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    }
  });
}));

export default router; 