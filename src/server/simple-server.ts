import express from 'express';
import cors from 'cors';

const app = express();
const PORT = 3001;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Basic logging
app.use((req, _res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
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

// Session storage for conversations
const sessions = new Map();

// AI Chat endpoint with dynamic responses
app.post('/api/chat', (req, res) => {
  try {
    const { message, sessionId } = req.body;
    
    if (!message) {
      return res.status(400).json({
        success: false,
        error: { message: 'Message is required' },
      });
    }

    const currentSessionId = sessionId || 'session_' + Date.now();
    
    // Get or create session
    if (!sessions.has(currentSessionId)) {
      sessions.set(currentSessionId, {
        messages: [],
        stage: 'welcome',
        userData: {},
        consentGiven: false,
        questionStep: 0
      });
    }
    
    const session = sessions.get(currentSessionId);
    session.messages.push({ role: 'user', content: message, timestamp: new Date() });
    
    // Generate dynamic response based on message content and session state
    let botResponse = '';
    let newStage = session.stage;
    
    const lowerMessage = message.toLowerCase();
    
    // Handle different conversation flows
    if (session.stage === 'welcome' || lowerMessage.includes('hello') || lowerMessage.includes('hi') || lowerMessage.includes('start')) {
      botResponse = `Hello! 👋 Welcome to Metaphor Mortgages! I'm your AI mortgage assistant.

🔒 **Privacy Notice:** Your information will be handled according to Canadian privacy laws (PIPEDA) and FSRA guidelines.

Do you consent to proceed with the mortgage pre-qualification process?

I can help you with:
• Mortgage pre-qualification questionnaire
• Real-time rate calculations 
• Property value estimates
• Down payment planning
• Credit score guidance
• First-time buyer programs

Type "yes" to consent and begin, or ask me any mortgage questions!`;
      newStage = 'consent';
      
    } else if (session.stage === 'consent' && (lowerMessage.includes('yes') || lowerMessage.includes('consent') || lowerMessage.includes('agree'))) {
      session.consentGiven = true;
      botResponse = `Perfect! ✅ Thank you for your consent.

Let's start your mortgage pre-qualification! I'll ask you 8 smart questions to provide personalized recommendations.

**Question 1 of 8:** Are you a first-time homebuyer in Canada?

Please answer: Yes or No`;
      newStage = 'questionnaire';
      session.questionStep = 1;
      
    } else if (session.stage === 'questionnaire') {
      // Handle questionnaire responses
      const questions = [
        "Are you a first-time homebuyer in Canada?",
        "What city/province is the property in?",
        "What's your estimated property value (CAD)?",
        "How much down payment do you have available?",
        "What's your employment status? (Full-time/Part-time/Self-employed/Retired)",
        "What's your annual income range? (Under $50k/$50k-$75k/$75k-$100k/$100k+)",
        "What's your credit score range? (Excellent 750+/Good 700-749/Fair 650-699/Poor below 650)",
        "Do you consent to be contacted by a licensed mortgage agent?"
      ];
      
      // Store the answer
      session.userData[`question_${session.questionStep}`] = message;
      session.questionStep++;
      
      if (session.questionStep <= 8) {
        botResponse = `Great! I've recorded your answer: "${message}"

**Question ${session.questionStep} of 8:** ${questions[session.questionStep - 1]}`;
      } else {
        // Questionnaire complete - calculate personalized rates
        const propertyValue = parseFloat(session.userData.question_3?.replace(/[^0-9.]/g, '')) || 500000;
        const downPayment = parseFloat(session.userData.question_4?.replace(/[^0-9.]/g, '')) || 100000;
        const creditScore = session.userData.question_7 || 'Good (700-749)';
        
        // Calculate rates
        let baseRate = 4.5;
        let creditAdjustment = 0;
        
        if (creditScore.includes('Excellent')) creditAdjustment = -0.5;
        else if (creditScore.includes('Good')) creditAdjustment = -0.25;
        else if (creditScore.includes('Fair')) creditAdjustment = 0.25;
        else if (creditScore.includes('Poor')) creditAdjustment = 0.5;
        
        const downPaymentPercent = (downPayment / propertyValue) * 100;
        let dpAdjustment = 0;
        if (downPaymentPercent >= 20) dpAdjustment = -0.25;
        else if (downPaymentPercent < 10) dpAdjustment = 0.25;
        
        const finalRate = baseRate + creditAdjustment + dpAdjustment;
        const mortgageAmount = propertyValue - downPayment;
        const monthlyRate = finalRate / 100 / 12;
        const monthlyPayment = mortgageAmount * (monthlyRate * Math.pow(1 + monthlyRate, 300)) / (Math.pow(1 + monthlyRate, 300) - 1);
        
        botResponse = `🎉 **Congratulations! Your mortgage pre-qualification is complete!**

📊 **Your Personalized Results:**
• Property Value: $${propertyValue.toLocaleString()}
• Down Payment: $${downPayment.toLocaleString()} (${downPaymentPercent.toFixed(1)}%)
• Mortgage Amount: $${mortgageAmount.toLocaleString()}

💰 **Your Rates:**
• 5-Year Fixed Rate: ${finalRate.toFixed(2)}%
• Monthly Payment: $${Math.round(monthlyPayment).toLocaleString()}
• Stress Test Rate: ${Math.max(5.25, finalRate + 2).toFixed(2)}%

${downPaymentPercent < 20 ? '⚠️ CMHC insurance required (down payment < 20%)' : '✅ No CMHC insurance required'}

🏠 **Next Steps:**
1. Contact a licensed mortgage agent for final approval
2. Get a property appraisal
3. Gather required documents
4. Submit formal application

Would you like me to connect you with a mortgage specialist, or do you have other questions?`;
        newStage = 'completed';
      }
      
    } else if (lowerMessage.includes('rate') || lowerMessage.includes('calculate') || lowerMessage.includes('payment')) {
      botResponse = `💰 **Current Canadian Mortgage Rates:**

🏦 **Prime Rates:**
• 5-Year Fixed: 4.5% - 5.2%
• Variable Rate: 6.0% - 6.8%
• 3-Year Fixed: 4.2% - 4.9%

📊 **Stress Test Rate:** 5.25% (Bank of Canada)

For personalized rates based on your situation, I'd need to ask you a few questions. Would you like to:
1. Start the full questionnaire
2. Get a quick estimate (just tell me property value and down payment)
3. Learn about rate factors

What would you prefer?`;
      
    } else if (lowerMessage.includes('mortgage') || lowerMessage.includes('buy') || lowerMessage.includes('home') || lowerMessage.includes('house')) {
      botResponse = `🏠 **Great! I can help you with your mortgage needs.**

Here's what I can do for you:

🎯 **Pre-Qualification Process:**
• Smart 8-question assessment
• Personalized rate calculations  
• Down payment analysis
• Affordability estimates

📋 **Canadian Mortgage Basics:**
• Minimum 5% down payment (first-time buyers)
• 20% down avoids CMHC insurance
• Maximum 25-year amortization
• Stress test at 5.25% or contract rate + 2%

💡 **Special Programs:**
• First-Time Home Buyer Incentive
• Home Buyers' Plan (RRSP withdrawal)
• Provincial programs available

Would you like to start your pre-qualification, or do you have specific questions?`;
      
    } else if (lowerMessage.includes('help') || lowerMessage.includes('what') || lowerMessage.includes('how')) {
      botResponse = `🤖 **I'm here to help with your Canadian mortgage needs!**

**I can assist with:**
• Pre-qualification questionnaire (8 questions)
• Real-time rate calculations
• Down payment planning
• Credit score impact analysis
• First-time buyer guidance
• CMHC insurance requirements
• Stress test calculations

**Popular commands:**
• "Start questionnaire" - Begin pre-qualification
• "Calculate rates" - Get current rates
• "Help with down payment" - Down payment guidance
• "First time buyer" - Special programs info

**Just tell me what you'd like to know!** I'm trained on Canadian mortgage regulations, PIPEDA compliance, and FSRA guidelines.`;
      
    } else {
      // Default intelligent response
      botResponse = `I understand you said: "${message}"

I'm your Canadian mortgage assistant, and I'm here to help you with:

🏠 **Mortgage Services:**
• Pre-qualification (takes 3-5 minutes)
• Rate calculations and comparisons
• Down payment strategies
• Credit improvement tips

💬 **Try saying:**
• "I want to get pre-qualified"
• "What are current rates?"
• "Help me calculate payments"
• "I'm a first-time buyer"

What specific mortgage question can I help you with today?`;
    }
    
    // Update session
    session.stage = newStage;
    session.messages.push({ role: 'assistant', content: botResponse, timestamp: new Date() });
    sessions.set(currentSessionId, session);
    
    const response = {
      success: true,
      data: {
        message: botResponse,
        sessionId: currentSessionId,
        stage: newStage,
        questionStep: session.questionStep,
        consentGiven: session.consentGiven,
        nextSteps: getNextSteps(newStage)
      },
    };

    return res.json(response);
  } catch (error) {
    console.error('Chat error:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
    });
  }
});

function getNextSteps(stage: string) {
  switch(stage) {
    case 'welcome': return ['Give consent', 'Ask questions'];
    case 'consent': return ['Start questionnaire', 'Get rates'];
    case 'questionnaire': return ['Answer questions', 'Complete assessment'];
    case 'completed': return ['Contact agent', 'Get documents'];
    default: return ['Continue conversation'];
  }
}

// Questionnaire steps endpoint
app.get('/api/questionnaire/steps', (_req, res) => {
  const steps = [
    { id: 1, question: "Are you a first-time homebuyer in Canada?", type: "boolean" },
    { id: 2, question: "What city/province is the property in?", type: "text" },
    { id: 3, question: "What's your estimated property value (CAD)?", type: "number" },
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

    // Canadian mortgage rate calculation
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
    const monthlyRate = fixedRate / 100 / 12;
    const numPayments = 25 * 12; // 25 year amortization
    const monthlyPayment = mortgageAmount * (monthlyRate * Math.pow(1 + monthlyRate, numPayments)) / (Math.pow(1 + monthlyRate, numPayments) - 1);

    return res.json({
      success: true,
      data: {
        rates: {
          fixed5Year: fixedRate.toFixed(2) + '%',
          variable: variableRate.toFixed(2) + '%',
          monthlyPayment: Math.round(monthlyPayment),
          creditAdjustment,
          downPaymentAdjustment
        },
        qualification: {
          downPaymentPercent: downPaymentPercent.toFixed(1) + '%',
          mortgageAmount: mortgageAmount,
          stressTestRate: Math.max(5.25, fixedRate + 2).toFixed(2) + '%',
          cmhcRequired: downPaymentPercent < 20
        }
      }
    });
  } catch (error) {
    console.error('Rate calculation error:', error);
    return res.status(500).json({
      success: false,
      error: { message: 'Internal server error' },
    });
  }
});

// Error handling
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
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
  console.log(`\n🚀 METAPHOR MORTGAGES API SERVER RUNNING!`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🌐 API docs: http://localhost:${PORT}/api`);
  console.log(`💬 Chat endpoint: http://localhost:${PORT}/api/chat`);
  console.log(`\n🎉 MORTGAGE LEAD SYSTEM READY!`);
  console.log(`Frontend: http://localhost:3000 (Metaphor Mortgages Dashboard)`);
  console.log(`Backend: http://localhost:${PORT}`);
  console.log(`\n📋 Test the system:`);
  console.log(`1. Open http://localhost:3000 for the Metaphor Mortgages interface`);
  console.log(`2. Start a conversation with the AI mortgage assistant`);
  console.log(`3. Complete the qualification questionnaire`);
  console.log(`4. Get personalized mortgage rates and recommendations`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  process.exit(0);
});