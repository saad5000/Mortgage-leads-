import { Router } from 'express';
import { body, query, validationResult } from 'express-validator';
import { prisma } from '../index';
import { logger } from '../utils/logger';
import { CustomError } from '../middleware/errorHandler';
import { asyncHandler } from '../middleware/errorHandler';
import { requireAgentOrAdmin } from '../middleware/auth';
import notificationService from '../services/notificationService';

const router = Router();

// Validation rules
const leadValidation = [
  body('firstName').trim().isLength({ min: 2 }),
  body('lastName').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail(),
  body('phone').optional().isMobilePhone(),
  body('province').optional().isString(),
  body('city').optional().isString(),
  body('postalCode').optional().isPostalCode('CA'),
  body('annualIncome').optional().isNumeric(),
  body('employmentType').optional().isIn(['FULL_TIME', 'PART_TIME', 'SELF_EMPLOYED', 'CONTRACTOR', 'RETIRED', 'UNEMPLOYED', 'STUDENT']),
  body('creditScore').optional().isInt({ min: 300, max: 900 }),
  body('downPayment').optional().isNumeric(),
  body('propertyValue').optional().isNumeric(),
  body('mortgageAmount').optional().isNumeric(),
  body('propertyType').optional().isIn(['DETACHED_HOUSE', 'SEMI_DETACHED', 'TOWNHOUSE', 'CONDOMINIUM', 'APARTMENT', 'MULTI_UNIT', 'COMMERCIAL', 'LAND']),
  body('purchaseType').optional().isIn(['FIRST_TIME_BUYER', 'MOVE_UP', 'REFINANCE', 'INVESTMENT', 'RENOVATION', 'CONSTRUCTION']),
  body('language').optional().isIn(['ENGLISH', 'FRENCH'])
];

// Get all leads with filtering and pagination
router.get('/', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const {
    page = '1',
    limit = '20',
    status,
    priority,
    province,
    city,
    purchaseType,
    propertyType,
    assignedAgentId,
    source,
    startDate,
    endDate,
    search
  } = req.query;

  const pageNum = parseInt(page as string);
  const limitNum = parseInt(limit as string);
  const skip = (pageNum - 1) * limitNum;

  // Build where clause
  const whereClause: any = {};

  if (status) whereClause.status = status;
  if (priority) whereClause.priority = priority;
  if (province) whereClause.province = province;
  if (city) whereClause.city = { contains: city as string, mode: 'insensitive' };
  if (purchaseType) whereClause.purchaseType = purchaseType;
  if (propertyType) whereClause.propertyType = propertyType;
  if (assignedAgentId) whereClause.assignedAgentId = assignedAgentId;
  if (source) whereClause.source = source;

  // Date range filter
  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate as string);
    if (endDate) whereClause.createdAt.lte = new Date(endDate as string);
  }

  // Search filter
  if (search) {
    whereClause.OR = [
      { firstName: { contains: search as string, mode: 'insensitive' } },
      { lastName: { contains: search as string, mode: 'insensitive' } },
      { email: { contains: search as string, mode: 'insensitive' } },
      { phone: { contains: search as string, mode: 'insensitive' } },
      { city: { contains: search as string, mode: 'insensitive' } }
    ];
  }

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.assignedAgentId = req.user.id;
  }

  // Get leads with related data
  const [leads, total] = await Promise.all([
    prisma.lead.findMany({
      where: whereClause,
      include: {
        assignedAgent: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true
          }
        },
        conversations: {
          select: {
            id: true,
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
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limitNum
    }),
    prisma.lead.count({ where: whereClause })
  ]);

  res.json({
    success: true,
    data: {
      leads,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        pages: Math.ceil(total / limitNum)
      }
    }
  });
}));

// Get lead by ID
router.get('/:id', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      assignedAgent: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          role: true
        }
      },
      conversations: {
        orderBy: { createdAt: 'desc' }
      },
      appointments: {
        include: {
          agent: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true
            }
          }
        },
        orderBy: { startTime: 'desc' }
      }
    }
  });

  if (!lead) {
    throw new CustomError('Lead not found', 404);
  }

  // Check if user has access to this lead
  if (req.user?.role === 'AGENT' && lead.assignedAgentId !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  res.json({
    success: true,
    data: { lead }
  });
}));

// Create new lead
router.post('/', leadValidation, asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const leadData = req.body;

  // Check if lead already exists
  const existingLead = await prisma.lead.findFirst({
    where: { email: leadData.email }
  });

  if (existingLead) {
    throw new CustomError('Lead with this email already exists', 409);
  }

  // Create lead
  const lead = await prisma.lead.create({
    data: {
      ...leadData,
      source: leadData.source || 'MANUAL_ENTRY',
      consentGiven: true,
      consentDate: new Date()
    },
    include: {
      assignedAgent: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  });

  // Log analytics
  await prisma.analytics.create({
    data: {
      eventType: 'LEAD_CREATED',
      eventData: {
        source: leadData.source || 'MANUAL_ENTRY',
        province: leadData.province,
        city: leadData.city,
        purchaseType: leadData.purchaseType
      },
      leadId: lead.id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    }
  });

  logger.info('Lead created:', {
    leadId: lead.id,
    email: lead.email,
    createdBy: req.user?.id || 'system'
  });

  res.status(201).json({
    success: true,
    data: { lead }
  });
}));

// Update lead
router.put('/:id', requireAgentOrAdmin, leadValidation, asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const { id } = req.params;
  const updateData = req.body;

  // Check if lead exists
  const existingLead = await prisma.lead.findUnique({
    where: { id },
    include: { assignedAgent: true }
  });

  if (!existingLead) {
    throw new CustomError('Lead not found', 404);
  }

  // Check if user has access to this lead
  if (req.user?.role === 'AGENT' && existingLead.assignedAgentId !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  // Update lead
  const lead = await prisma.lead.update({
    where: { id },
    data: updateData,
    include: {
      assignedAgent: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  });

  // Log analytics
  await prisma.analytics.create({
    data: {
      eventType: 'LEAD_UPDATED',
      eventData: {
        updatedFields: Object.keys(updateData),
        previousStatus: existingLead.status,
        newStatus: updateData.status
      },
      leadId: lead.id,
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    }
  });

  logger.info('Lead updated:', {
    leadId: lead.id,
    updatedBy: req.user?.id
  });

  res.json({
    success: true,
    data: { lead }
  });
}));

// Delete lead
router.delete('/:id', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;

  const lead = await prisma.lead.findUnique({
    where: { id }
  });

  if (!lead) {
    throw new CustomError('Lead not found', 404);
  }

  // Check if user has access to this lead
  if (req.user?.role === 'AGENT' && lead.assignedAgentId !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  // Soft delete by updating status to ARCHIVED
  await prisma.lead.update({
    where: { id },
    data: { status: 'ARCHIVED' }
  });

  logger.info('Lead archived:', {
    leadId: id,
    archivedBy: req.user?.id
  });

  res.json({
    success: true,
    message: 'Lead archived successfully'
  });
}));

// Assign lead to agent
router.post('/:id/assign', requireAgentOrAdmin, [
  body('agentId').isString()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const { id } = req.params;
  const { agentId } = req.body;

  // Check if lead exists
  const lead = await prisma.lead.findUnique({
    where: { id }
  });

  if (!lead) {
    throw new CustomError('Lead not found', 404);
  }

  // Check if agent exists
  const agent = await prisma.user.findUnique({
    where: { id: agentId }
  });

  if (!agent || agent.role !== 'AGENT') {
    throw new CustomError('Agent not found', 404);
  }

  // Update lead assignment
  const updatedLead = await prisma.lead.update({
    where: { id },
    data: { assignedAgentId: agentId },
    include: {
      assignedAgent: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  });

  // Send notification to agent
  await notificationService.sendLeadAssignmentNotification(id, agentId);

  // Log analytics
  await prisma.analytics.create({
    data: {
      eventType: 'LEAD_ASSIGNED',
      eventData: {
        agentId,
        previousAgentId: lead.assignedAgentId
      },
      leadId: id,
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    }
  });

  logger.info('Lead assigned:', {
    leadId: id,
    agentId,
    assignedBy: req.user?.id
  });

  res.json({
    success: true,
    data: { lead: updatedLead }
  });
}));

// Update lead status
router.patch('/:id/status', requireAgentOrAdmin, [
  body('status').isIn(['NEW', 'CONTACTED', 'QUALIFIED', 'APPOINTMENT_SCHEDULED', 'APPOINTMENT_COMPLETED', 'CONVERTED', 'LOST', 'ARCHIVED'])
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const { id } = req.params;
  const { status } = req.body;

  const lead = await prisma.lead.findUnique({
    where: { id }
  });

  if (!lead) {
    throw new CustomError('Lead not found', 404);
  }

  // Check if user has access to this lead
  if (req.user?.role === 'AGENT' && lead.assignedAgentId !== req.user.id) {
    throw new CustomError('Access denied', 403);
  }

  const updatedLead = await prisma.lead.update({
    where: { id },
    data: { status },
    include: {
      assignedAgent: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true
        }
      }
    }
  });

  // Log analytics
  await prisma.analytics.create({
    data: {
      eventType: 'LEAD_STATUS_CHANGED',
      eventData: {
        previousStatus: lead.status,
        newStatus: status
      },
      leadId: id,
      userId: req.user?.id,
      ipAddress: req.ip,
      userAgent: req.get('User-Agent')
    }
  });

  logger.info('Lead status updated:', {
    leadId: id,
    previousStatus: lead.status,
    newStatus: status,
    updatedBy: req.user?.id
  });

  res.json({
    success: true,
    data: { lead: updatedLead }
  });
}));

// Get lead statistics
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
    whereClause.assignedAgentId = req.user.id;
  }

  const [
    totalLeads,
    statusStats,
    sourceStats,
    provinceStats,
    monthlyStats
  ] = await Promise.all([
    prisma.lead.count({ where: whereClause }),
    prisma.lead.groupBy({
      by: ['status'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.lead.groupBy({
      by: ['source'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.lead.groupBy({
      by: ['province'],
      where: whereClause,
      _count: { id: true }
    }),
    prisma.lead.groupBy({
      by: ['createdAt'],
      where: whereClause,
      _count: { id: true }
    })
  ]);

  res.json({
    success: true,
    data: {
      totalLeads,
      statusStats,
      sourceStats,
      provinceStats,
      monthlyStats
    }
  });
}));

// Export leads
router.get('/export/csv', requireAgentOrAdmin, asyncHandler(async (req, res) => {
  const { startDate, endDate, status, province } = req.query;

  const whereClause: any = {};
  if (startDate || endDate) {
    whereClause.createdAt = {};
    if (startDate) whereClause.createdAt.gte = new Date(startDate as string);
    if (endDate) whereClause.createdAt.lte = new Date(endDate as string);
  }
  if (status) whereClause.status = status;
  if (province) whereClause.province = province;

  // Role-based filtering
  if (req.user?.role === 'AGENT') {
    whereClause.assignedAgentId = req.user.id;
  }

  const leads = await prisma.lead.findMany({
    where: whereClause,
    include: {
      assignedAgent: {
        select: {
          firstName: true,
          lastName: true,
          email: true
        }
      }
    },
    orderBy: { createdAt: 'desc' }
  });

  // Convert to CSV
  const csvHeaders = [
    'ID',
    'First Name',
    'Last Name',
    'Email',
    'Phone',
    'Province',
    'City',
    'Status',
    'Priority',
    'Purchase Type',
    'Property Type',
    'Annual Income',
    'Down Payment',
    'Property Value',
    'Mortgage Amount',
    'Assigned Agent',
    'Source',
    'Created At'
  ];

  const csvRows = leads.map(lead => [
    lead.id,
    lead.firstName,
    lead.lastName,
    lead.email,
    lead.phone || '',
    lead.province,
    lead.city,
    lead.status,
    lead.priority,
    lead.purchaseType || '',
    lead.propertyType || '',
    lead.annualIncome || '',
    lead.downPayment || '',
    lead.propertyValue || '',
    lead.mortgageAmount || '',
    lead.assignedAgent ? `${lead.assignedAgent.firstName} ${lead.assignedAgent.lastName}` : '',
    lead.source || '',
    lead.createdAt.toISOString()
  ]);

  const csvContent = [csvHeaders, ...csvRows]
    .map(row => row.map(field => `"${field}"`).join(','))
    .join('\n');

  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename=leads.csv');
  res.send(csvContent);
}));

export default router; 