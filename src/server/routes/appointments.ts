import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { prisma } from '../index';
import { logger } from '../utils/logger';
import { CustomError } from '../middleware/errorHandler';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAgentOrAdmin } from '../middleware/auth';
import notificationService from '../services/notificationService';

const router = Router();

// Get appointments with filtering and pagination
router.get('/', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const {
    page = '1',
    limit = '20',
    status,
    meetingType,
    agentId,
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
  if (meetingType) whereClause.meetingType = meetingType;
  if (agentId) whereClause.agentId = agentId;
  if (leadId) whereClause.leadId = leadId;

  // Date range filter
  if (startDate || endDate) {
    whereClause.startTime = {};
    if (startDate) whereClause.startTime.gte = new Date(startDate as string);
    if (endDate) whereClause.startTime.lte = new Date(endDate as string);
  }

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.agentId = req.user.id;
  }

  // Get appointments with related data
  const [appointments, total] = await Promise.all([
    prisma.appointment.findMany({
      where: whereClause,
      include: {
        lead: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true
          }
        },
        agent: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true
          }
        }
      },
      orderBy: { startTime: 'asc' },
      skip,
      take: limitNum
    }),
    prisma.appointment.count({ where: whereClause })
  ]);

  res.json({
    success: true,
    data: {
      appointments,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    }
  });
}));

// Get appointment by ID
router.get('/:id', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const appointment = await prisma.appointment.findUnique({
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
      },
      agent: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  });

  if (!appointment) {
    throw new CustomError('Appointment not found', 404);
  }

  // Check if user has access to this appointment
  if (req.user?.role === 'AGENT' && appointment.agentId !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  res.json({
    success: true,
    data: { appointment }
  });
}));

// Create new appointment
router.post('/', requireAgentOrAdmin, [
  body('leadId').isString(),
  body('title').trim().isLength({ min: 1 }),
  body('startTime').isISO8601(),
  body('endTime').isISO8601(),
  body('duration').isInt({ min: 15, max: 480 }),
  body('meetingType').isIn(['IN_PERSON', 'VIRTUAL', 'PHONE']),
  body('location').optional().isString(),
  body('description').optional().isString()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const {
    leadId,
    agentId,
    title,
    startTime,
    endTime,
    duration,
    meetingType,
    location,
    description
  } = req.body;

  // Check if lead exists
  const lead = await prisma.lead.findUnique({
    where: { id: leadId }
  });

  if (!lead) {
    throw new CustomError('Lead not found', 404);
  }

  // Check if agent exists (if specified)
  if (agentId) {
    const agent = await prisma.user.findUnique({
      where: { id: agentId }
    });

    if (!agent || agent.role !== 'AGENT') {
      throw new CustomError('Agent not found', 404);
    }
  }

  // Check for scheduling conflicts
  const conflictingAppointment = await prisma.appointment.findFirst({
    where: {
      OR: [
        { agentId: agentId || req.user?.id },
        { leadId }
      ],
      startTime: {
        lt: new Date(endTime)
      },
      endTime: {
        gt: new Date(startTime)
      },
      status: {
        in: ['SCHEDULED', 'CONFIRMED']
      }
    }
  });

  if (conflictingAppointment) {
    throw new CustomError('Scheduling conflict detected', 409);
  }

  // Create appointment
  const appointment = await prisma.appointment.create({
    data: {
      leadId,
      agentId: agentId || req.user?.id,
      title,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      duration,
      meetingType,
      location,
      description,
      status: 'SCHEDULED'
    },
    include: {
      lead: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true
        }
      },
      agent: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  });

  // Send confirmation notification
  await notificationService.sendAppointmentConfirmation(appointment.id);

  // Log analytics
  await prisma.analytics.create({
    data: {
      eventType: 'APPOINTMENT_CREATED',
      eventData: {
        meetingType,
        duration,
        agentId: appointment.agentId
      },
      leadId: appointment.leadId,
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    }
  });

  logger.info('Appointment created:', {
    appointmentId: appointment.id,
    leadId: appointment.leadId,
    agentId: appointment.agentId,
    createdBy: req.user?.id
  });

  res.status(201).json({
    success: true,
    data: { appointment }
  });
}));

// Update appointment
router.put('/:id', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updateData = req.body;

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: { agent: true }
  });

  if (!appointment) {
    throw new CustomError('Appointment not found', 404);
  }

  // Check if user has access to this appointment
  if (req.user?.role === 'AGENT' && appointment.agentId !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  // Update appointment
  const updatedAppointment = await prisma.appointment.update({
    where: { id },
    data: updateData,
    include: {
      lead: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true
        }
      },
      agent: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  });

  logger.info('Appointment updated:', {
    appointmentId: id,
    updatedBy: req.user?.id
  });

  res.json({
    success: true,
    data: { appointment: updatedAppointment }
  });
}));

// Update appointment status
router.patch('/:id/status', requireAgentOrAdmin, [
  body('status').isIn(['SCHEDULED', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'])
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const { id } = req.params;
  const { status } = req.body;

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: { agent: true }
  });

  if (!appointment) {
    throw new CustomError('Appointment not found', 404);
  }

  // Check if user has access to this appointment
  if (req.user?.role === 'AGENT' && appointment.agentId !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  const updatedAppointment = await prisma.appointment.update({
    where: { id },
    data: { status },
    include: {
      lead: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          phone: true
        }
      },
      agent: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  });

  // Send appropriate notification based on status change
  if (status === 'CANCELLED') {
    await notificationService.sendAppointmentCancellation(id);
  }

  logger.info('Appointment status updated:', {
    appointmentId: id,
    previousStatus: appointment.status,
    newStatus: status,
    updatedBy: req.user?.id
  });

  res.json({
    success: true,
    data: { appointment: updatedAppointment }
  });
}));

// Delete appointment
router.delete('/:id', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const appointment = await prisma.appointment.findUnique({
    where: { id },
    include: { agent: true }
  });

  if (!appointment) {
    throw new CustomError('Appointment not found', 404);
  }

  // Check if user has access to this appointment
  if (req.user?.role === 'AGENT' && appointment.agentId !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  await prisma.appointment.delete({
    where: { id }
  });

  logger.info('Appointment deleted:', {
    appointmentId: id,
    deletedBy: req.user?.id
  });

  res.json({
    success: true,
    message: 'Appointment deleted successfully'
  });
}));

// Get appointment statistics
router.get('/stats/overview', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const whereClause: any = {};
  if (startDate || endDate) {
    whereClause.startTime = {};
    if (startDate) whereClause.startTime.gte = new Date(startDate as string);
    if (endDate) whereClause.startTime.lte = new Date(endDate as string);
  }

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.agentId = req.user.id;
  }

  const [
    totalAppointments,
    statusStats,
    meetingTypeStats,
    dailyStats
  ] = await Promise.all([
    prisma.appointment.count({ where: whereClause }),
    prisma.appointment.groupBy({
      by: ['status'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.appointment.groupBy({
      by: ['meetingType'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.appointment.groupBy({
      by: ['startTime'],
      where: whereClause,
      _count: { id: true }
    })
  ]);

  res.json({
    success: true,
    data: {
      totalAppointments,
      statusStats,
      meetingTypeStats,
      dailyStats
    }
  });
}));

export default router; 