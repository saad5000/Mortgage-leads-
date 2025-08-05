import { Server as SocketIOServer } from 'socket.io';
import { prisma } from '../index';
import { logger } from '../utils/logger';
import AIAgent, { ConversationContext, Message } from '../services/aiAgent';

interface ChatSession {
  sessionId: string;
  leadId?: string;
  agent: AIAgent;
  conversationHistory: Message[];
  lastActivity: Date;
}

// Store active chat sessions
const activeSessions = new Map<string, ChatSession>();

export const setupSocketIO = (io: SocketIOServer) => {
  // Authentication middleware
  io.use(async (socket, next) => {
    try {
      // For public chat, we'll use session-based authentication
      const sessionId = socket.handshake.auth.sessionId || socket.id;
      socket.data.sessionId = sessionId;
      next();
    } catch (error) {
      logger.error('Socket authentication error:', error);
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    logger.info('Client connected:', socket.id);

    // Initialize chat session
    const sessionId = socket.data.sessionId;
    let session: ChatSession;

    // Create or retrieve existing session
    if (activeSessions.has(sessionId)) {
      session = activeSessions.get(sessionId)!;
      session.lastActivity = new Date();
    } else {
      session = {
        sessionId,
        agent: new AIAgent({ sessionId }),
        conversationHistory: [],
        lastActivity: new Date()
      };
      activeSessions.set(sessionId, session);
    }

    // Send welcome message
    socket.emit('chat:message', {
      type: 'ai',
      message: 'Hello! I\'m your Canadian mortgage expert. How can I help you today?',
      timestamp: new Date(),
      sessionId
    });

    // Handle chat messages
    socket.on('chat:message', async (data: { message: string; leadId?: string }) => {
      try {
        logger.info('Received chat message:', { sessionId, message: data.message });

        // Update session activity
        session.lastActivity = new Date();
        if (data.leadId) {
          session.leadId = data.leadId;
          session.agent.updateContext({ leadId: data.leadId });
        }

        // Add user message to history
        const userMessage: Message = {
          role: 'user',
          content: data.message
        };
        session.conversationHistory.push(userMessage);

        // Send typing indicator
        socket.emit('chat:typing', { isTyping: true });

        // Process message with AI agent
        const aiResponse = await session.agent.processMessage(
          data.message,
          session.conversationHistory.slice(0, -1) // Send history without current message
        );

        // Add AI response to history
        const aiMessage: Message = {
          role: 'assistant',
          content: aiResponse.message
        };
        session.conversationHistory.push(aiMessage);

        // Stop typing indicator
        socket.emit('chat:typing', { isTyping: false });

        // Send AI response
        socket.emit('chat:message', {
          type: 'ai',
          message: aiResponse.message,
          timestamp: new Date(),
          sessionId,
          stage: aiResponse.stage,
          actions: aiResponse.actions,
          shouldEscalate: aiResponse.shouldEscalate
        });

        // Handle escalation
        if (aiResponse.shouldEscalate) {
          socket.emit('chat:escalate', {
            message: 'I\'m connecting you with a human mortgage agent. Please wait a moment...',
            timestamp: new Date()
          });
          
          // Notify admin/agents about escalation
          io.to('admin').emit('chat:escalation', {
            sessionId,
            leadId: session.leadId,
            lastMessage: data.message,
            timestamp: new Date()
          });
        }

        // Handle appointment scheduling
        if (aiResponse.appointmentScheduled) {
          socket.emit('chat:appointment_scheduled', {
            message: 'Great! Your appointment has been scheduled. You\'ll receive a confirmation email shortly.',
            timestamp: new Date()
          });
        }

        // Create lead if we have enough information
        if (!session.leadId && aiResponse.collectedData) {
          const leadId = await session.agent.createLead();
          if (leadId) {
            session.leadId = leadId;
            session.agent.updateContext({ leadId });
            
            // Notify about new lead
            io.to('admin').emit('lead:new', {
              leadId,
              sessionId,
              timestamp: new Date()
            });
          }
        }

        // Update conversation in database
        await updateConversation(session);

      } catch (error) {
        logger.error('Error processing chat message:', error);
        
        socket.emit('chat:typing', { isTyping: false });
        socket.emit('chat:error', {
          message: 'Sorry, I\'m having trouble processing your message. Please try again.',
          timestamp: new Date()
        });
      }
    });

    // Handle lead creation
    socket.on('chat:create_lead', async (data: any) => {
      try {
        const leadId = await session.agent.createLead();
        if (leadId) {
          session.leadId = leadId;
          session.agent.updateContext({ leadId });
          
          socket.emit('chat:lead_created', {
            leadId,
            message: 'Thank you! I\'ve created your profile. A mortgage agent will contact you soon.',
            timestamp: new Date()
          });

          // Notify admin about new lead
          io.to('admin').emit('lead:new', {
            leadId,
            sessionId,
            timestamp: new Date()
          });
        }
      } catch (error) {
        logger.error('Error creating lead:', error);
        socket.emit('chat:error', {
          message: 'Sorry, there was an error creating your profile. Please try again.',
          timestamp: new Date()
        });
      }
    });

    // Handle appointment scheduling
    socket.on('chat:schedule_appointment', async (data: any) => {
      try {
        // This would integrate with calendar service
        socket.emit('chat:appointment_scheduling', {
          message: 'I\'m checking available appointment times...',
          timestamp: new Date()
        });

        // For now, just acknowledge
        socket.emit('chat:appointment_scheduled', {
          message: 'Appointment scheduling feature coming soon!',
          timestamp: new Date()
        });
      } catch (error) {
        logger.error('Error scheduling appointment:', error);
        socket.emit('chat:error', {
          message: 'Sorry, there was an error scheduling your appointment.',
          timestamp: new Date()
        });
      }
    });

    // Handle admin joining chat
    socket.on('admin:join_chat', (data: { sessionId: string; adminId: string }) => {
      socket.join(`chat:${data.sessionId}`);
      socket.emit('admin:chat_joined', {
        sessionId: data.sessionId,
        message: 'You have joined the chat session.',
        timestamp: new Date()
      });
    });

    // Handle admin message
    socket.on('admin:message', async (data: { sessionId: string; message: string; adminId: string }) => {
      try {
        const targetSession = activeSessions.get(data.sessionId);
        if (targetSession) {
          // Send message to client
          io.to(`chat:${data.sessionId}`).emit('chat:message', {
            type: 'admin',
            message: data.message,
            timestamp: new Date(),
            sessionId: data.sessionId,
            adminId: data.adminId
          });

          // Log admin message
          await logAdminMessage(data.sessionId, data.message, data.adminId);
        }
      } catch (error) {
        logger.error('Error sending admin message:', error);
      }
    });

    // Handle typing indicators
    socket.on('chat:typing_start', () => {
      socket.broadcast.to(`chat:${sessionId}`).emit('chat:typing', { isTyping: true });
    });

    socket.on('chat:typing_stop', () => {
      socket.broadcast.to(`chat:${sessionId}`).emit('chat:typing', { isTyping: false });
    });

    // Handle disconnection
    socket.on('disconnect', () => {
      logger.info('Client disconnected:', socket.id);
      
      // Update session activity
      if (session) {
        session.lastActivity = new Date();
      }
    });

    // Handle admin authentication
    socket.on('admin:auth', async (data: { token: string }) => {
      try {
        // Verify admin token (simplified for now)
        if (data.token === 'admin_token') {
          socket.join('admin');
          socket.emit('admin:authenticated', {
            message: 'Admin authentication successful',
            timestamp: new Date()
          });
        } else {
          socket.emit('admin:auth_error', {
            message: 'Invalid admin token',
            timestamp: new Date()
          });
        }
      } catch (error) {
        logger.error('Admin authentication error:', error);
        socket.emit('admin:auth_error', {
          message: 'Authentication failed',
          timestamp: new Date()
        });
      }
    });
  });

  // Cleanup inactive sessions every 30 minutes
  setInterval(() => {
    const now = new Date();
    const inactiveThreshold = 30 * 60 * 1000; // 30 minutes

    for (const [sessionId, session] of activeSessions.entries()) {
      if (now.getTime() - session.lastActivity.getTime() > inactiveThreshold) {
        activeSessions.delete(sessionId);
        logger.info('Cleaned up inactive session:', sessionId);
      }
    }
  }, 30 * 60 * 1000);

  return io;
};

// Update conversation in database
async function updateConversation(session: ChatSession): Promise<void> {
  try {
    if (session.leadId) {
      await prisma.conversation.upsert({
        where: {
          leadId_sessionId: {
            leadId: session.leadId,
            sessionId: session.sessionId
          }
        },
        update: {
          messages: session.conversationHistory,
          updatedAt: new Date()
        },
        create: {
          leadId: session.leadId,
          sessionId: session.sessionId,
          messages: session.conversationHistory,
          aiModel: process.env.OPENAI_MODEL || 'gpt-4',
          language: session.agent.getContext().language || 'ENGLISH',
          status: 'ACTIVE'
        }
      });
    }
  } catch (error) {
    logger.error('Error updating conversation:', error);
  }
}

// Log admin message
async function logAdminMessage(sessionId: string, message: string, adminId: string): Promise<void> {
  try {
    const session = activeSessions.get(sessionId);
    if (session && session.leadId) {
      await prisma.conversation.update({
        where: {
          leadId_sessionId: {
            leadId: session.leadId,
            sessionId: sessionId
          }
        },
        data: {
          messages: {
            push: {
              role: 'admin',
              content: message,
              timestamp: new Date(),
              adminId
            }
          },
          updatedAt: new Date()
        }
      });
    }
  } catch (error) {
    logger.error('Error logging admin message:', error);
  }
}

// Get active sessions (for admin dashboard)
export function getActiveSessions(): ChatSession[] {
  return Array.from(activeSessions.values());
}

// Get session by ID
export function getSession(sessionId: string): ChatSession | undefined {
  return activeSessions.get(sessionId);
} 