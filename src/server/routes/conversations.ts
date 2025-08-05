import { Router } from 'express';
import { query, validationResult } from 'express-validator';
import { prisma } from '../index';
import { logger } from '../utils/logger';
import { CustomError } from '../middleware/errorHandler';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAgentOrAdmin } from '../middleware/auth';

const router = Router();

// Get conversations with filtering and pagination
router.get('/', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const {
    page = '1',
    limit = '20',
    status,
    language,
    leadId,
    startDate,
    endDate
  } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  // Build where clause
  const whereClause: any = {};

  if (status) whereClause.status = status;
  if (language) whereClause.language = language;
  if (leadId) whereClause.leadId = leadId;

  // Date range filter
  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate as string);
    if (endDate) whereClause.createdAt.lte = new Date(endDate as string);
  }

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.lead = {
      assignedAgentId: req.user.id
    };
  }

  // Get conversations with related data
  const [conversations, total] = await Promise.all([
    prisma.conversation.findMany({
      where: whereClause,
      include: {
        lead: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            assignedAgent: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true
              }
            }
          }
        }
      },
      orderBy: { updatedAt: 'desc' },
      skip,
      take: limitNum
    }),
    prisma.conversation.count({ where: whereClause })
  ]);

  res.json({
    success: true,
    data: {
      conversations,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    }
  });
}));

// Get conversation by ID
router.get('/:id', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: {
      lead: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
          assignedAgent: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        }
      }
    }
  });

  if (!conversation) {
    throw new CustomError('Conversation not found', 404);
  }

  // Check if user has access to this conversation
  if (req.user?.role === 'AGENT' && conversation.lead?.assignedAgent?.id !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  res.json({
    success: true,
    data: { conversation }
  });
}));

// Get conversation by lead ID
router.get('/lead/:leadId', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { leadId } = req.params;

  const conversations = await prisma.conversation.findMany({
    where: { leadId },
    include: {
      lead: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          assignedAgent: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  // Check if user has access to this lead's conversations
  if (req.user?.role === 'AGENT' && conversations[0]?.lead?.assignedAgent?.id !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  res.json({
    success: true,
    data: { conversations }
  });
}));

// Get conversation by session ID
router.get('/session/:sessionId', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { sessionId } = req.params;

  const conversation = await prisma.conversation.findFirst({
    where: { sessionId },
    include: {
      lead: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          assignedAgent: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        }
      }
    },
    orderBy: { updatedAt: 'desc' }
  });

  if (!conversation) {
    return res.json({
      success: true,
      data: { conversation: null }
    });
  }

  // Check if user has access to this conversation
  if (req.user?.role === 'AGENT' && conversation.lead?.assignedAgent?.id !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  res.json({
    success: true,
    data: { conversation }
  });
}));

// Update conversation status
router.patch('/:id/status', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (!['ACTIVE', 'PAUSED', 'ENDED', 'ESCALATED'].includes(status)) {
    throw new CustomError('Invalid status', 400);
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: {
      lead: {
        select: {
          assignedAgent: {
            select: { id: true }
          }
        }
      }
    }
  });

  if (!conversation) {
    throw new CustomError('Conversation not found', 404);
  }

  // Check if user has access to this conversation
  if (req.user?.role === 'AGENT' && conversation.lead?.assignedAgent?.id !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  const updatedConversation = await prisma.conversation.update({
    where: { id },
    data: { 
      status,
      endedAt: status === 'ENDED' ? new Date() : null
    },
    include: {
      lead: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          assignedAgent: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        }
      }
    }
  });

  logger.info('Conversation status updated:', {
    conversationId: id,
    previousStatus: conversation.status,
    newStatus: status,
    updatedBy: req.user?.id
  });

  res.json({
    success: true,
    data: { conversation: updatedConversation }
  });
}));

// Add message to conversation
router.post('/:id/messages', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { role, content } = req.body;

  if (!['user', 'assistant', 'admin'].includes(role)) {
    throw new CustomError('Invalid message role', 400);
  }

  if (!content || content.trim().length === 0) {
    throw new CustomError('Message content is required', 400);
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id },
    include: {
      lead: {
        select: {
          assignedAgent: {
            select: { id: true }
          }
        }
      }
    }
  });

  if (!conversation) {
    throw new CustomError('Conversation not found', 404);
  }

  // Check if user has access to this conversation
  if (req.user?.role === 'AGENT' && conversation.lead?.assignedAgent?.id !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  // Add new message to conversation
  const messages = conversation.messages as any[];
  messages.push({
    role,
    content,
    timestamp: new Date(),
    ...(role === 'admin' && { adminId: req.user?.id })
  });

  const updatedConversation = await prisma.conversation.update({
    where: { id },
    data: { 
      messages,
      updatedAt: new Date()
    },
    include: {
      lead: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          assignedAgent: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        }
      }
    }
  });

  logger.info('Message added to conversation:', {
    conversationId: id,
    role,
    contentLength: content.length,
    addedBy: req.user?.id
  });

  res.json({
    success: true,
    data: { conversation: updatedConversation }
  });
}));

// Get conversation statistics
router.get('/stats/overview', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const whereClause: any = {};
  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate as string);
    if (endDate) whereClause.createdAt.lte = new Date(endDate as string);
  }

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.lead = {
      assignedAgentId: req.user.id
    };
  }

  const [
    totalConversations,
    statusStats,
    languageStats,
    dailyStats
  ] = await Promise.all([
    prisma.conversation.count({ where: whereClause }),
    prisma.conversation.groupBy({
      by: ['status'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.conversation.groupBy({
      by: ['language'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.conversation.groupBy({
      by: ['createdAt'],
      where: whereClause,
      _count: { id: true }
    })
  ]);

  res.json({
    success: true,
    data: {
      totalConversations,
      statusStats,
      languageStats,
      dailyStats
    }
  });
}));

export default router; 