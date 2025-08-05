import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import toast from 'react-hot-toast';

interface Message {
  id: string;
  type: 'user' | 'ai' | 'system';
  message: string;
  timestamp: Date;
  sessionId?: string;
  stage?: string;
  actions?: string[];
  shouldEscalate?: boolean;
}

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  messages: Message[];
  sendMessage: (message: string) => void;
  clearMessages: () => void;
  isTyping: boolean;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (context === undefined) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

interface SocketProviderProps {
  children: ReactNode;
}

export const SocketProvider: React.FC<SocketProviderProps> = ({ children }) => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);

  useEffect(() => {
    // Initialize socket connection
    const newSocket = io(process.env.REACT_APP_SOCKET_URL || 'http://localhost:3001', {
      auth: {
        sessionId: generateSessionId()
      }
    });

    setSocket(newSocket);

    // Connection events
    newSocket.on('connect', () => {
      setIsConnected(true);
      console.log('Connected to chat server');
    });

    newSocket.on('disconnect', () => {
      setIsConnected(false);
      console.log('Disconnected from chat server');
    });

    newSocket.on('connect_error', (error) => {
      console.error('Socket connection error:', error);
      toast.error('Connection error. Please refresh the page.');
    });

    // Chat events
    newSocket.on('chat:message', (data: any) => {
      const newMessage: Message = {
        id: Date.now().toString(),
        type: data.type || 'ai',
        message: data.message,
        timestamp: new Date(data.timestamp || Date.now()),
        sessionId: data.sessionId,
        stage: data.stage,
        actions: data.actions,
        shouldEscalate: data.shouldEscalate
      };

      setMessages(prev => [...prev, newMessage]);
    });

    newSocket.on('chat:typing', (data: { isTyping: boolean }) => {
      setIsTyping(data.isTyping);
    });

    newSocket.on('chat:error', (data: { message: string }) => {
      toast.error(data.message);
    });

    newSocket.on('chat:escalate', (data: { message: string }) => {
      const escalationMessage: Message = {
        id: Date.now().toString(),
        type: 'system',
        message: data.message,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, escalationMessage]);
      toast.info('Connecting you with a human agent...');
    });

    newSocket.on('chat:appointment_scheduled', (data: { message: string }) => {
      const appointmentMessage: Message = {
        id: Date.now().toString(),
        type: 'system',
        message: data.message,
        timestamp: new Date()
      };
      setMessages(prev => [...prev, appointmentMessage]);
      toast.success('Appointment scheduled successfully!');
    });

    // Cleanup on unmount
    return () => {
      newSocket.close();
    };
  }, []);

  const generateSessionId = (): string => {
    return 'session_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
  };

  const sendMessage = (message: string) => {
    if (!socket || !isConnected) {
      toast.error('Not connected to chat server');
      return;
    }

    if (!message.trim()) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      type: 'user',
      message: message.trim(),
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);

    // Send message to server
    socket.emit('chat:message', {
      message: message.trim()
    });
  };

  const clearMessages = () => {
    setMessages([]);
  };

  const value: SocketContextType = {
    socket,
    isConnected,
    messages,
    sendMessage,
    clearMessages,
    isTyping
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
}; 