import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { logger } from './utils/logger';

const app = express();
const PORT = process.env['PORT'] || 3001;

// Middleware
app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Basic logging middleware
app.use((_req, _res, next) => {
  logger.info('Request received');
  next();
});

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: 'Metaphor Mortgages API is running',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  });
});

// Basic API endpoints
app.get('/api', (_req, res) => {
  res.json({
    success: true,
    message: 'Metaphor Mortgages API',
    endpoints: {
      health: '/health',
      api: '/api',
      chat: '/api/chat',
    },
  });
});

// AI Chat endpoint (simplified)
app.post('/api/chat', (req, res) => {
  try {
    const { message, sessionId } = req.body;
    
    if (!message) {
      return res.status(400).json({
        success: false,
        error: { message: 'Message is required' },
      });
    }

    // Simple response for testing the mortgage lead system
    const response = {
      success: true,
      data: {
        message: `Welcome to Metaphor Mortgages! I'm your Canadian mortgage assistant. You said: "${message}". 

Before we begin, your information will be handled according to Canadian privacy laws (PIPEDA) and FSRA guidelines. Do you consent to proceed with the mortgage pre-qualification process?

I can help you with:
• Mortgage pre-qualification
• Rate calculations
• Property value estimates
• Down payment planning
• Credit score guidance

How can I assist you today?`,
        sessionId: sessionId || 'test-session',
        stage: 'consent_disclosure',
        consentRequired: true,
        personalizedRates: null,
        nextSteps: ['Get consent', 'Start questionnaire', 'Calculate rates'],
      },
    };

    return res.json(response);
  } catch (error) {
    logger.error('Chat error:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
    });
  }
});

// Questionnaire steps endpoint
app.get('/api/questionnaire/steps', (_req, res) => {
  const steps = [
    { id: 1, question: "Are you a first-time homebuyer?", type: "boolean" },
    { id: 2, question: "What city/province is the property in?", type: "text" },
    { id: 3, question: "What's your estimated property value?", type: "number" },
    { id: 4, question: "How much down payment do you have available?", type: "number" },
    { id: 5, question: "What's your employment status?", type: "select", options: ["Full-time", "Part-time", "Self-employed", "Retired"] },
    { id: 6, question: "What's your annual income range?", type: "select", options: ["Under $50k", "$50k-$75k", "$75k-$100k", "$100k+"] },
    { id: 7, question: "What's your credit score range?", type: "select", options: ["Excellent (750+)", "Good (700-749)", "Fair (650-699)", "Poor (below 650)"] },
    { id: 8, question: "Do you consent to be contacted by a licensed mortgage agent?", type: "boolean" }
  ];

  res.json({
    success: true,
    data: { steps }
  });
});

// Rate calculation endpoint
app.post('/api/calculate-rates', (req, res) => {
  try {
    const { propertyValue, downPayment, creditScore } = req.body;

    // Simple rate calculation logic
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
  } catch (error) {
    logger.error('Rate calculation error:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
    });
  }
});

// Error handling
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error:', err);
  res.status(500).json({
    success: false,
    error: { message: 'Internal server error' },
  });
});

// 404 handler
app.use('*', (_req, res) => {
  res.status(404).json({
    success: false,
    error: { message: 'Endpoint not found' },
  });
});

// Start server
app.listen(PORT, () => {
  logger.info(`🚀 Metaphor Mortgages API server running on port ${PORT}`);
  logger.info(`📊 Health check: http://localhost:${PORT}/health`);
  logger.info(`🌐 API docs: http://localhost:${PORT}/api`);
  logger.info(`💬 Chat endpoint: http://localhost:${PORT}/api/chat`);
  console.log(`\n🎉 MORTGAGE LEAD SYSTEM READY!`);
  console.log(`Frontend: http://localhost:3000`);
  console.log(`Backend: http://localhost:${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  process.exit(0);
});