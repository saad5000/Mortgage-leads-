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
  logger.info(`Request logged`);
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

    // Simple response for testing
    const response = {
      success: true,
      data: {
        message: `Hello! I'm your Metaphor Mortgage Assistant. You said: "${message}". This is a test response while we set up the full AI system.`,
        sessionId: sessionId || 'test-session',
        stage: 'consent_disclosure',
        consentRequired: true,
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
};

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