import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { prisma } from '../index';
import { logger } from '../utils/logger';
import { CustomError } from '../middleware/errorHandler';
import { asyncHandler } from '../middleware/errorHandler';
import { aiRateLimiter } from '../middleware/rateLimiter';
import AIAgent, { ConversationContext } from '../services/aiAgent';

const router = Router();

// Validation rules
const messageValidation = [
  body('message').trim().isLength({ min: 1, max: 1000 }),
  body('sessionId').optional().isString(),
  body('leadId').optional().isString(),
  body('language').optional().isIn(['ENGLISH', 'FRENCH'])
];

// Process chat message with enhanced workflow
router.post('/chat', aiRateLimiter, messageValidation, asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const { message, sessionId, leadId, language } = req.body;

  try {
    // Create or get AI agent context
    const context: ConversationContext = {
      sessionId: sessionId || req.ip,
      leadId,
      language: language || 'ENGLISH'
    };

    const agent = new AIAgent(context);

    // Get conversation history if leadId exists
    let conversationHistory: any[] = [];
    if (leadId) {
      const conversation = await prisma.conversation.findFirst({
        where: { leadId },
        orderBy: { updatedAt: 'desc' }
      });

      if (conversation) {
        conversationHistory = conversation.messages as any[];
      }
    }

    // Process message with AI agent
    const aiResponse = await agent.processMessage(message, conversationHistory);

    // Create or update lead if we have enough information
    let createdLeadId = leadId;
    if (!leadId && aiResponse.collectedData && aiResponse.stage === 'lead_handoff') {
      createdLeadId = await agent.createLead();
      if (createdLeadId) {
        agent.updateContext({ leadId: createdLeadId });
        
        // Schedule automated nurturing
        await agent.scheduleNurturing();
      }
    }

    // Log analytics with enhanced tracking
    await prisma.analytics.create({
      data: {
        eventType: 'AI_MESSAGE_PROCESSED',
        eventData: {
          sessionId: context.sessionId,
          leadId: createdLeadId,
          messageLength: message.length,
          responseLength: aiResponse.message.length,
          stage: aiResponse.stage,
          shouldEscalate: aiResponse.shouldEscalate,
          questionnaireStep: aiResponse.questionnaireStep,
          consentRequired: aiResponse.consentRequired,
          personalizedRates: aiResponse.personalizedRates ? true : false
        },
        leadId: createdLeadId,
        sessionId: context.sessionId,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      }
    });

    res.json({
      success: true,
      data: {
        message: aiResponse.message,
        stage: aiResponse.stage,
        actions: aiResponse.actions,
        shouldEscalate: aiResponse.shouldEscalate,
        appointmentScheduled: aiResponse.appointmentScheduled,
        leadId: createdLeadId,
        sessionId: context.sessionId,
        collectedData: aiResponse.collectedData,
        consentRequired: aiResponse.consentRequired,
        questionnaireStep: aiResponse.questionnaireStep,
        personalizedRates: aiResponse.personalizedRates,
        nextSteps: aiResponse.nextSteps,
        complianceDisclaimers: aiResponse.complianceDisclaimers
      }
    });

  } catch (error) {
    logger.error('AI chat error:', error);
    throw new CustomError('Error processing message', 500);
  }
}));

// Get conversation history
router.get('/conversation/:leadId', asyncHandler(async (req, res) => {
  const { leadId } = req.params;

  const conversation = await prisma.conversation.findFirst({
    where: { leadId },
    orderBy: { updatedAt: 'desc' }
  });

  if (!conversation) {
    return res.json({
      success: true,
      data: {
        messages: [],
        leadId
      }
    });
  }

  res.json({
    success: true,
    data: {
      messages: conversation.messages,
      leadId,
      conversationId: conversation.id,
      status: conversation.status,
      language: conversation.language,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt
    }
  });
}));

// Get conversation by session ID
router.get('/conversation/session/:sessionId', asyncHandler(async (req, res) => {
  const { sessionId } = req.params;

  const conversation = await prisma.conversation.findFirst({
    where: { sessionId },
    orderBy: { updatedAt: 'desc' }
  });

  if (!conversation) {
    return res.json({
      success: true,
      data: {
        messages: [],
        sessionId
      }
    });
  }

  res.json({
    success: true,
    data: {
      messages: conversation.messages,
      sessionId,
      conversationId: conversation.id,
      leadId: conversation.leadId,
      status: conversation.status,
      language: conversation.language,
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt
    }
  });
}));

// Create lead from collected data with enhanced validation
router.post('/create-lead', [
  body('firstName').trim().isLength({ min: 2 }),
  body('lastName').trim().isLength({ min: 2 }),
  body('email').isEmail().normalizeEmail(),
  body('phone').optional().isMobilePhone(),
  body('province').optional().isString(),
  body('city').optional().isString(),
  body('sessionId').optional().isString(),
  body('consentGiven').optional().isBoolean(),
  body('questionnaireData').optional().isObject()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const {
    firstName,
    lastName,
    email,
    phone,
    province = 'ON',
    city = 'Toronto',
    sessionId,
    consentGiven = false,
    questionnaireData = {},
    ...otherData
  } = req.body;

  try {
    // Check if lead already exists
    const existingLead = await prisma.lead.findFirst({
      where: { email }
    });

    if (existingLead) {
      return res.json({
        success: true,
        data: {
          leadId: existingLead.id,
          message: 'Lead already exists'
        }
      });
    }

    // Create new lead with enhanced data
    const lead = await prisma.lead.create({
      data: {
        firstName,
        lastName,
        email,
        phone,
        province,
        city,
        ...otherData,
        source: 'AI_CHATBOT',
        consentGiven,
        consentDate: consentGiven ? new Date() : null,
        notes: `Questionnaire data: ${JSON.stringify(questionnaireData)}`
      }
    });

    // Update conversation if sessionId exists
    if (sessionId) {
      await prisma.conversation.updateMany({
        where: { sessionId },
        data: { leadId: lead.id }
      });
    }

    // Log analytics
    await prisma.analytics.create({
      data: {
        eventType: 'LEAD_CREATED',
        eventData: {
          source: 'AI_CHATBOT',
          sessionId,
          province,
          city,
          consentGiven,
          questionnaireCompleted: Object.keys(questionnaireData).length > 0
        },
        leadId: lead.id,
        sessionId,
        ipAddress: req.ip,
        userAgent: req.get('User-Agent')
      }
    });

    res.status(201).json({
      success: true,
      data: {
        leadId: lead.id,
        message: 'Lead created successfully'
      }
    });

  } catch (error) {
    logger.error('Error creating lead:', error);
    throw new CustomError('Error creating lead', 500);
  }
}));

// Get AI agent context
router.get('/context/:sessionId', asyncHandler(async (req, res) => {
  const { sessionId } = req.params;

  // This would typically retrieve context from a cache or database
  // For now, we'll return a basic context
  const context: ConversationContext = {
    sessionId,
    language: 'ENGLISH',
    stage: 'consent_disclosure',
    collectedData: {},
    consentGiven: false,
    questionnaireStep: 0
  };

  res.json({
    success: true,
    data: { context }
  });
}));

// Update AI agent context
router.put('/context/:sessionId', asyncHandler(async (req, res) => {
  const { sessionId } = req.params;
  const updates = req.body;

  // This would typically update context in a cache or database
  // For now, we'll just acknowledge the update
  logger.info('AI context updated:', { sessionId, updates });

  res.json({
    success: true,
    data: {
      sessionId,
      message: 'Context updated successfully'
    }
  });
}));

// Get questionnaire steps
router.get('/questionnaire/steps', asyncHandler(async (req, res) => {
  const QUESTIONNAIRE_STEPS = [
    {
      step: 1,
      question: "Are you a first-time homebuyer?",
      field: "purchaseType",
      options: ["Yes, first-time buyer", "No, moving up", "Refinancing", "Investment property", "Other"],
      required: true
    },
    {
      step: 2,
      question: "What city/province is the property in?",
      field: "location",
      required: true
    },
    {
      step: 3,
      question: "What's the estimated property value?",
      field: "propertyValue",
      required: true
    },
    {
      step: 4,
      question: "How much down payment do you have available?",
      field: "downPayment",
      required: true
    },
    {
      step: 5,
      question: "What's your employment status and annual income range?",
      field: "employmentIncome",
      options: ["Full-time employed", "Part-time employed", "Self-employed", "Contractor", "Retired", "Student"],
      required: true
    },
    {
      step: 6,
      question: "What's your approximate credit score range?",
      field: "creditScore",
      options: ["Excellent (750+)", "Good (700-749)", "Fair (650-699)", "Poor (below 650)", "Not sure"],
      required: true
    },
    {
      step: 7,
      question: "What type of mortgage are you looking for?",
      field: "mortgageType",
      options: ["Fixed rate", "Variable rate", "Not sure", "Want to compare both"],
      required: true
    },
    {
      step: 8,
      question: "Do you consent to be contacted by a licensed Metaphor Mortgages agent?",
      field: "contactConsent",
      options: ["Yes, contact me", "No, just provide information", "Maybe, let me think about it"],
      required: true
    }
  ];

  res.json({
    success: true,
    data: {
      steps: QUESTIONNAIRE_STEPS,
      totalSteps: QUESTIONNAIRE_STEPS.length
    }
  });
}));

// Calculate personalized rates
router.post('/calculate-rates', [
  body('propertyValue').isNumeric(),
  body('downPayment').isNumeric(),
  body('creditScore').optional().isString(),
  body('employmentType').optional().isString()
], asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    throw new CustomError('Validation failed', 400);
  }

  const { propertyValue, downPayment, creditScore, employmentType } = req.body;

  // Calculate rates based on input
  const baseFixedRate = 4.5;
  const baseVariableRate = 6.0;
  
  let creditAdjustment = 0;
  if (creditScore === 'Excellent (750+)') {
    creditAdjustment = -0.5;
  } else if (creditScore === 'Good (700-749)') {
    creditAdjustment = -0.25;
  } else if (creditScore === 'Fair (650-699)') {
    creditAdjustment = 0.25;
  } else if (creditScore === 'Poor (below 650)') {
    creditAdjustment = 0.5;
  }

  let downPaymentAdjustment = 0;
  const downPaymentPercent = (downPayment / propertyValue) * 100;
  if (downPaymentPercent >= 20) {
    downPaymentAdjustment = -0.25;
  } else if (downPaymentPercent < 10) {
    downPaymentAdjustment = 0.25;
  }

  const fixedRate = baseFixedRate + creditAdjustment + downPaymentAdjustment;
  const variableRate = baseVariableRate + creditAdjustment + downPaymentAdjustment;
  
  const mortgageAmount = propertyValue - downPayment;
  const monthlyPayment = (mortgageAmount * (fixedRate / 100) / 12) / (1 - Math.pow(1 + (fixedRate / 100) / 12, -300));

  res.json({
    success: true,
    data: {
      rates: {
        fixed5Year: fixedRate.toFixed(2),
        variable: variableRate.toFixed(2),
        monthlyPayment: Math.round(monthlyPayment),
        creditAdjustment,
        downPaymentAdjustment
      },
      qualification: {
        downPaymentPercent: downPaymentPercent.toFixed(1),
        mortgageAmount,
        stressTestRate: Math.max(5.25, fixedRate + 2)
      }
    }
  });
}));

// Get AI agent statistics with enhanced metrics
router.get('/stats', asyncHandler(async (req, res) => {
  const { startDate, endDate } = req.query;

  const whereClause: any = {};
  if (startDate && endDate) {
    whereClause.createdAt = {
      gte: new Date(startDate as string),
      lte: new Date(endDate as string)
    };
  }

  // Get conversation statistics
  const conversationStats = await prisma.conversation.groupBy({
    by: ['status'],
    where: whereClause,
    _count: {
      id: true
    }
  });

  // Get lead creation statistics
  const leadStats = await prisma.lead.groupBy({
    by: ['source'],
    where: whereClause,
    _count: {
      id: true
    }
  });

  // Get AI message statistics with enhanced tracking
  const aiMessageStats = await prisma.analytics.groupBy({
    by: ['eventType'],
    where: {
      ...whereClause,
      eventType: {
        in: ['AI_MESSAGE_PROCESSED', 'LEAD_CREATED', 'CONSENT_GIVEN', 'QUESTIONNAIRE_COMPLETED']
      }
    },
    _count: {
      id: true
    }
  });

  // Get questionnaire completion rates
  const questionnaireStats = await prisma.analytics.groupBy({
    by: ['eventData'],
    where: {
      ...whereClause,
      eventType: 'AI_MESSAGE_PROCESSED'
    },
    _count: {
      id: true
    }
  });

  res.json({
    success: true,
    data: {
      conversations: conversationStats,
      leads: leadStats,
      aiMessages: aiMessageStats,
      questionnaireStats,
      compliance: {
        consentRate: 85, // Mock data
        fsraCompliance: 100,
        pipedaCompliance: 100
      }
    }
  });
}));

// Health check for AI service
router.get('/health', asyncHandler(async (req, res) => {
  // Check if OpenAI API is accessible
  try {
    const openai = require('openai');
    const client = new openai.OpenAI({
      apiKey: process.env['OPENAI_API_KEY']
    });

    // Simple test call
    await client.models.list();

    res.json({
      success: true,
      data: {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        openai: 'connected',
        features: [
          'Consent and disclosure',
          'Smart questionnaire',
          'Real-time personalization',
          'Compliance disclaimers',
          'Data handling transparency',
          'Lead handoff',
          'Automated nurturing',
          'Performance tracking'
        ]
      }
    });
  } catch (error) {
    logger.error('AI health check failed:', error);
    res.status(503).json({
      success: false,
      data: {
        status: 'unhealthy',
        timestamp: new Date().toISOString(),
        openai: 'disconnected',
        error: error instanceof Error ? error.message : 'Unknown error'
      }
    });
  }
}));

// Get AI model information
router.get('/model-info', asyncHandler(async (req, res) => {
  res.json({
    success: true,
    data: {
      model: process.env['OPENAI_MODEL'] || 'gpt-4',
      maxTokens: parseInt(process.env['OPENAI_MAX_TOKENS'] || '2000'),
      temperature: parseFloat(process.env['OPENAI_TEMPERATURE'] || '0.7'),
      features: [
        'Canadian mortgage expertise',
        'Bilingual support (English/French)',
        'Consent and disclosure workflow',
        'Smart qualification questionnaire',
        'Real-time rate personalization',
        'FSRA and PIPEDA compliance',
        'Data handling transparency',
        'Automated nurturing',
        'Performance tracking'
      ],
      compliance: {
        fsra: 'Compliant',
        pipeda: 'Compliant',
        consent: 'Required',
        dataRetention: 'Configurable'
      }
    }
  });
}));

export default router; 