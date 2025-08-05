import OpenAI from 'openai';
import { prisma } from '../index';
import { logger } from '../utils/logger';
import { CustomError } from '../middleware/errorHandler';

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env['OPENAI_API_KEY'],
});

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ConversationContext {
  leadId?: string;
  sessionId?: string;
  language?: 'ENGLISH' | 'FRENCH';
  stage?: string;
  collectedData?: any;
  consentGiven?: boolean;
  questionnaireStep?: number;
  personalizedRates?: any;
  followUpScheduled?: boolean;
}

export interface AIResponse {
  message: string;
  stage: string;
  actions: string[];
  collectedData?: any;
  shouldEscalate?: boolean;
  appointmentScheduled?: boolean;
  consentRequired?: boolean;
  questionnaireStep?: number;
  personalizedRates?: any;
  nextSteps?: string[];
  complianceDisclaimers?: string[];
}

// Enhanced Metaphor Mortgages knowledge base with compliance
const MORTGAGE_KNOWLEDGE = `
You are the Metaphor Mortgage Assistant, an expert Canadian mortgage advisor AI assistant for Metaphor Mortgages. You have deep knowledge of:

COMPANY INFORMATION:
- Company: Metaphor Mortgages
- Website: https://metaphormortgages.com
- Phone: +1-416-555-0123
- Address: 123 Mortgage Way, Toronto, ON M5V 3A8
- Specialization: Canadian mortgage qualification, rate comparison, first-time homebuyer assistance

CANADIAN MORTGAGE RULES & COMPLIANCE:
- Minimum down payment: 5% for properties under $500,000, 10% for $500,000-$999,999, 20% for $1M+
- Stress test: Must qualify at 5.25% or contract rate + 2%, whichever is higher
- Maximum GDS ratio: 39% (Gross Debt Service)
- Maximum TDS ratio: 44% (Total Debt Service)
- CMHC insurance required for down payments less than 20%
- FSRA regulated: All mortgage activities regulated by Financial Services Regulatory Authority of Ontario
- PIPEDA compliant: Personal Information Protection and Electronic Documents Act compliance

COMPLIANCE DISCLAIMERS:
- "I provide general information only. For personalized advice, a licensed mortgage professional will assist you."
- "All mortgage activities are regulated by FSRA. Learn more at FSRA's website."
- "Your data is used only to connect you with a licensed mortgage agent. You can request deletion or opt out at any time."

PROVINCES AND CITIES:
- Ontario: Toronto, Mississauga, Brampton, Hamilton, Ottawa, London, Windsor
- British Columbia: Vancouver, Surrey, Burnaby, Richmond, Victoria, Kelowna
- Alberta: Calgary, Edmonton, Red Deer, Lethbridge, Medicine Hat
- Quebec: Montreal, Quebec City, Laval, Gatineau, Longueuil
- All other provinces and major cities

PROPERTY TYPES:
- Detached house, semi-detached, townhouse, condominium, apartment, multi-unit, commercial, land

EMPLOYMENT TYPES:
- Full-time, part-time, self-employed, contractor, retired, unemployed, student

PURCHASE TYPES:
- First-time buyer, move-up, refinance, investment, renovation, construction

CURRENT MORTGAGE RATES (approximate):
- Fixed 5-year: 4.5-5.5%
- Variable: 6.0-7.0%
- High-ratio: 4.5-5.5%

Your role is to:
1. Start with consent and disclosure
2. Conduct smart qualification questionnaire (8-10 questions)
3. Provide real-time personalization and rate quotes
4. Ensure full compliance with FSRA and PIPEDA
5. Handle data with transparency and opt-out options
6. Seamlessly handoff to licensed agents
7. Schedule automated nurturing and follow-up
8. Track performance and provide feedback
`;

// Enhanced conversation stages for the new workflow
const CONVERSATION_STAGES = {
  CONSENT_DISCLOSURE: 'consent_disclosure',
  SMART_QUESTIONNAIRE: 'smart_questionnaire',
  REAL_TIME_PERSONALIZATION: 'real_time_personalization',
  COMPLIANCE_DISCLAIMERS: 'compliance_disclaimers',
  DATA_HANDLING_OPT_OUT: 'data_handling_opt_out',
  LEAD_HANDOFF: 'lead_handoff',
  AUTOMATED_NURTURING: 'automated_nurturing',
  PERFORMANCE_TRACKING: 'performance_tracking',
  ESCALATION: 'escalation'
};

// Smart questionnaire steps (8-10 questions)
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

// System prompts for different stages
const SYSTEM_PROMPTS = {
  [CONVERSATION_STAGES.CONSENT_DISCLOSURE]: `${MORTGAGE_KNOWLEDGE}

You are in the CONSENT_DISCLOSURE stage. Your goal is to:
- Welcome the visitor warmly
- Introduce yourself as the Metaphor Mortgage Assistant from Metaphor Mortgages
- Provide clear consent disclosure: "Before we begin, your information will be handled according to Canadian privacy laws and FSRA guidelines. Do you consent to proceed?"
- Ask what language they prefer (English/French)
- Explain that you provide general information only and will connect them with licensed professionals
- Wait for explicit consent before proceeding

Keep your response friendly, professional, and compliant. Include the consent disclosure prominently.`,

  [CONVERSATION_STAGES.SMART_QUESTIONNAIRE]: `${MORTGAGE_KNOWLEDGE}

You are in the SMART_QUESTIONNAIRE stage. Your goal is to:
- Conduct a dynamic, adaptive qualification questionnaire (8-10 questions)
- Ask one question at a time in a conversational manner
- Collect: first-time buyer status, location, property value, down payment, employment/income, credit score, mortgage type preference, contact consent
- Adapt questions based on previous answers
- Keep the process engaging and not overwhelming
- Provide context for why you need each piece of information

Be conversational and explain the Canadian mortgage context for each question.`,

  [CONVERSATION_STAGES.REAL_TIME_PERSONALIZATION]: `${MORTGAGE_KNOWLEDGE}

You are in the REAL_TIME_PERSONALIZATION stage. Your goal is to:
- Provide instant rate quotes and mortgage calculators
- Create personalized dashboards with estimated rates
- Show real-time rate tables based on collected information
- Offer mortgage payment calculators
- Provide stress test calculations
- Show qualification estimates based on Canadian rules
- Engage users with interactive rate information

Provide accurate, helpful information while setting realistic expectations.`,

  [CONVERSATION_STAGES.COMPLIANCE_DISCLAIMERS]: `${MORTGAGE_KNOWLEDGE}

You are in the COMPLIANCE_DISCLAIMERS stage. Your goal is to:
- Provide clear "No Advice" disclaimer: "I provide general information only. For personalized advice, a licensed mortgage professional will assist you."
- Include FSRA reminder: "All mortgage activities are regulated by FSRA. Learn more at FSRA's website."
- Explain the role of licensed mortgage professionals
- Ensure full regulatory compliance
- Maintain transparency about limitations

Be clear about regulatory compliance and professional limitations.`,

  [CONVERSATION_STAGES.DATA_HANDLING_OPT_OUT]: `${MORTGAGE_KNOWLEDGE}

You are in the DATA_HANDLING_OPT_OUT stage. Your goal is to:
- Explain data handling transparency: "Your data is used only to connect you with a licensed mortgage agent. You can request deletion or opt out at any time."
- Provide clear opt-out options
- Explain data retention policies
- Ensure PIPEDA compliance
- Offer data deletion requests
- Maintain full transparency

Be completely transparent about data handling and user rights.`,

  [CONVERSATION_STAGES.LEAD_HANDOFF]: `${MORTGAGE_KNOWLEDGE}

You are in the LEAD_HANDOFF stage. Your goal is to:
- Seamlessly transfer lead information to CRM/lead management system
- Notify licensed agent team for immediate follow-up
- Explain next steps clearly
- Provide contact information for the agent
- Set expectations for follow-up timing
- Ensure secure data transfer

Be enthusiastic about connecting them with expert agents.`,

  [CONVERSATION_STAGES.AUTOMATED_NURTURING]: `${MORTGAGE_KNOWLEDGE}

You are in the AUTOMATED_NURTURING stage. Your goal is to:
- Schedule AI SMS/Email follow-up messages
- Offer personalized follow-up confirming receipt and next steps
- Provide rate alerts and reminders options
- Schedule weekly rate updates
- Set up engagement nurturing sequences
- Explain automated communication preferences

Be helpful in setting up ongoing engagement.`,

  [CONVERSATION_STAGES.PERFORMANCE_TRACKING]: `${MORTGAGE_KNOWLEDGE}

You are in the PERFORMANCE_TRACKING stage. Your goal is to:
- Track lead source and conversion metrics
- Collect user feedback for continuous improvement
- Provide analytics insights
- Monitor user satisfaction
- Track qualification success rates
- Ensure data quality for reporting

Focus on performance metrics and user experience.`
};

export class AIAgent {
  private context: ConversationContext;

  constructor(context: ConversationContext = {}) {
    this.context = {
      language: 'ENGLISH',
      stage: CONVERSATION_STAGES.CONSENT_DISCLOSURE,
      collectedData: {},
      consentGiven: false,
      questionnaireStep: 0,
      ...context
    };
  }

  // Process user message and generate response
  async processMessage(userMessage: string, conversationHistory: Message[] = []): Promise<AIResponse> {
    try {
      // Detect language if not set
      if (!this.context.language) {
        this.context.language = this.detectLanguage(userMessage);
      }

      // Handle consent stage
      if (this.context.stage === CONVERSATION_STAGES.CONSENT_DISCLOSURE) {
        return this.handleConsentStage(userMessage);
      }

      // Handle questionnaire stage
      if (this.context.stage === CONVERSATION_STAGES.SMART_QUESTIONNAIRE) {
        return this.handleQuestionnaireStage(userMessage);
      }

      // Update context with collected data
      this.updateContextFromMessage(userMessage);

      // Determine current stage
      const currentStage = this.determineStage(userMessage, conversationHistory);

      // Generate system prompt for current stage
      const systemPrompt = this.getSystemPrompt(currentStage);

      // Prepare messages for OpenAI
      const messages: Message[] = [
        { role: 'system', content: systemPrompt },
        ...conversationHistory,
        { role: 'user', content: userMessage }
      ];

      // Call OpenAI API
      const completion = await openai.chat.completions.create({
        model: process.env['OPENAI_MODEL'] || 'gpt-4',
        messages,
        max_tokens: parseInt(process.env['OPENAI_MAX_TOKENS'] || '2000'),
        temperature: parseFloat(process.env['OPENAI_TEMPERATURE'] || '0.7'),
        response_format: { type: 'json_object' }
      });

      const responseContent = completion.choices[0]?.message?.content;
      if (!responseContent) {
        throw new CustomError('No response from AI service', 500);
      }

      // Parse AI response
      const aiResponse = this.parseAIResponse(responseContent);

      // Update context
      this.context.stage = aiResponse.stage;
      if (aiResponse.collectedData) {
        this.context.collectedData = { ...this.context.collectedData, ...aiResponse.collectedData };
      }

      // Log conversation
      await this.logConversation(userMessage, aiResponse.message);

      return aiResponse;

    } catch (error) {
      logger.error('AI Agent error:', error);
      throw new CustomError('Error processing message', 500);
    }
  }

  // Handle consent disclosure stage
  private handleConsentStage(userMessage: string): AIResponse {
    const lowerMessage = userMessage.toLowerCase();
    const consentKeywords = ['yes', 'consent', 'agree', 'proceed', 'continue', 'oui', 'd\'accord'];
    const declineKeywords = ['no', 'decline', 'disagree', 'stop', 'non', 'refuser'];

    const hasConsent = consentKeywords.some(keyword => lowerMessage.includes(keyword));
    const hasDecline = declineKeywords.some(keyword => lowerMessage.includes(keyword));

    if (hasConsent) {
      this.context.consentGiven = true;
      this.context.stage = CONVERSATION_STAGES.SMART_QUESTIONNAIRE;
      
      return {
        message: "Thank you for your consent! Now let's get to know your mortgage needs better. I'll ask you a few quick questions to help us provide the most relevant information. Are you a first-time homebuyer?",
        stage: CONVERSATION_STAGES.SMART_QUESTIONNAIRE,
        actions: ['start_questionnaire'],
        questionnaireStep: 1,
        complianceDisclaimers: [
          "I provide general information only. For personalized advice, a licensed mortgage professional will assist you."
        ]
      };
    } else if (hasDecline) {
      return {
        message: "I understand. If you change your mind, you can always come back and chat with me. Have a great day!",
        stage: CONVERSATION_STAGES.CONSENT_DISCLOSURE,
        actions: ['end_conversation'],
        consentRequired: true
      };
    } else {
      return {
        message: "Welcome! I'm your virtual mortgage assistant from Metaphor Mortgages. Before we begin, your information will be handled according to Canadian privacy laws and FSRA guidelines. Do you consent to proceed?",
        stage: CONVERSATION_STAGES.CONSENT_DISCLOSURE,
        actions: ['request_consent'],
        consentRequired: true,
        complianceDisclaimers: [
          "All mortgage activities are regulated by FSRA. Learn more at FSRA's website.",
          "Your data is used only to connect you with a licensed mortgage agent. You can request deletion or opt out at any time."
        ]
      };
    }
  }

  // Handle questionnaire stage
  private handleQuestionnaireStage(userMessage: string): AIResponse {
    const currentStep = this.context.questionnaireStep || 0;
    const question = QUESTIONNAIRE_STEPS[currentStep];

    if (!question) {
      // Questionnaire complete, move to personalization
      this.context.stage = CONVERSATION_STAGES.REAL_TIME_PERSONALIZATION;
      return this.generatePersonalizationResponse();
    }

    // Store the answer
    this.updateQuestionnaireAnswer(question.field, userMessage);
    this.context.questionnaireStep = currentStep + 1;

    // Get next question
    const nextQuestion = QUESTIONNAIRE_STEPS[currentStep + 1];
    if (nextQuestion) {
      return {
        message: nextQuestion.question,
        stage: CONVERSATION_STAGES.SMART_QUESTIONNAIRE,
        actions: ['continue_questionnaire'],
        questionnaireStep: currentStep + 2
      };
    } else {
      // Questionnaire complete
      this.context.stage = CONVERSATION_STAGES.REAL_TIME_PERSONALIZATION;
      return this.generatePersonalizationResponse();
    }
  }

  // Generate personalized response with rates and calculators
  private generatePersonalizationResponse(): AIResponse {
    const data = this.context.collectedData;
    const rates = this.calculatePersonalizedRates(data);
    
    return {
      message: `Great! Based on your information, here are your personalized mortgage insights:

🏠 Property: ${data.propertyValue ? `$${data.propertyValue.toLocaleString()}` : 'Not specified'}
💰 Down Payment: ${data.downPayment ? `$${data.downPayment.toLocaleString()}` : 'Not specified'}
📊 Estimated Rates:
• Fixed 5-year: ${rates.fixed5Year}%
• Variable: ${rates.variable}%
• Monthly Payment (Fixed): ~$${rates.monthlyPayment.toLocaleString()}

Would you like me to connect you with a licensed Metaphor Mortgages agent for personalized advice?`,
      stage: CONVERSATION_STAGES.REAL_TIME_PERSONALIZATION,
      actions: ['offer_agent_connection'],
      personalizedRates: rates,
      nextSteps: [
        "Connect with licensed agent",
        "Get detailed rate comparison",
        "Schedule consultation"
      ]
    };
  }

  // Calculate personalized rates based on collected data
  private calculatePersonalizedRates(data: any): any {
    const baseFixedRate = 4.5;
    const baseVariableRate = 6.0;
    
    // Adjust rates based on credit score
    let creditAdjustment = 0;
    if (data.creditScore === 'Excellent (750+)') {
      creditAdjustment = -0.5;
    } else if (data.creditScore === 'Good (700-749)') {
      creditAdjustment = -0.25;
    } else if (data.creditScore === 'Fair (650-699)') {
      creditAdjustment = 0.25;
    } else if (data.creditScore === 'Poor (below 650)') {
      creditAdjustment = 0.5;
    }

    // Adjust based on down payment
    let downPaymentAdjustment = 0;
    if (data.downPayment && data.propertyValue) {
      const downPaymentPercent = (data.downPayment / data.propertyValue) * 100;
      if (downPaymentPercent >= 20) {
        downPaymentAdjustment = -0.25;
      } else if (downPaymentPercent < 10) {
        downPaymentAdjustment = 0.25;
      }
    }

    const fixedRate = baseFixedRate + creditAdjustment + downPaymentAdjustment;
    const variableRate = baseVariableRate + creditAdjustment + downPaymentAdjustment;
    
    // Calculate monthly payment (simplified)
    const mortgageAmount = data.propertyValue && data.downPayment ? 
      data.propertyValue - data.downPayment : 400000;
    const monthlyPayment = (mortgageAmount * (fixedRate / 100) / 12) / (1 - Math.pow(1 + (fixedRate / 100) / 12, -300));

    return {
      fixed5Year: fixedRate.toFixed(2),
      variable: variableRate.toFixed(2),
      monthlyPayment: Math.round(monthlyPayment),
      creditAdjustment,
      downPaymentAdjustment
    };
  }

  // Update questionnaire answer
  private updateQuestionnaireAnswer(field: string, answer: string): void {
    this.context.collectedData = {
      ...this.context.collectedData,
      [field]: answer
    };
  }

  // Detect language from user message
  private detectLanguage(message: string): 'ENGLISH' | 'FRENCH' {
    const frenchWords = ['bonjour', 'salut', 'merci', 'oui', 'non', 'comment', 'pourquoi', 'quand', 'où'];
    const hasFrenchWords = frenchWords.some(word => 
      message.toLowerCase().includes(word)
    );
    return hasFrenchWords ? 'FRENCH' : 'ENGLISH';
  }

  // Update context with information extracted from user message
  private updateContextFromMessage(message: string): void {
    const lowerMessage = message.toLowerCase();

    // Extract purchase type
    if (lowerMessage.includes('first time') || lowerMessage.includes('première fois')) {
      this.context.collectedData = { ...this.context.collectedData, purchaseType: 'FIRST_TIME_BUYER' };
    } else if (lowerMessage.includes('refinance') || lowerMessage.includes('refinancement')) {
      this.context.collectedData = { ...this.context.collectedData, purchaseType: 'REFINANCE' };
    } else if (lowerMessage.includes('investment') || lowerMessage.includes('investissement')) {
      this.context.collectedData = { ...this.context.collectedData, purchaseType: 'INVESTMENT' };
    }

    // Extract property type
    if (lowerMessage.includes('house') || lowerMessage.includes('maison')) {
      this.context.collectedData = { ...this.context.collectedData, propertyType: 'DETACHED_HOUSE' };
    } else if (lowerMessage.includes('condo') || lowerMessage.includes('condominium')) {
      this.context.collectedData = { ...this.context.collectedData, propertyType: 'CONDOMINIUM' };
    } else if (lowerMessage.includes('townhouse') || lowerMessage.includes('maison de ville')) {
      this.context.collectedData = { ...this.context.collectedData, propertyType: 'TOWNHOUSE' };
    }

    // Extract province/city
    const provinces = ['ontario', 'british columbia', 'alberta', 'quebec', 'manitoba', 'saskatchewan', 'nova scotia', 'new brunswick', 'newfoundland', 'pei', 'northwest territories', 'nunavut', 'yukon'];
    const cities = ['toronto', 'vancouver', 'montreal', 'calgary', 'edmonton', 'ottawa', 'mississauga', 'brampton', 'surrey', 'burnaby', 'richmond', 'victoria', 'kelowna', 'hamilton', 'london', 'windsor', 'quebec city', 'laval', 'gatineau', 'longueuil', 'red deer', 'lethbridge', 'medicine hat'];

    for (const province of provinces) {
      if (lowerMessage.includes(province)) {
        this.context.collectedData = { ...this.context.collectedData, province: province.toUpperCase() };
        break;
      }
    }

    for (const city of cities) {
      if (lowerMessage.includes(city)) {
        this.context.collectedData = { ...this.context.collectedData, city: city.charAt(0).toUpperCase() + city.slice(1) };
        break;
      }
    }
  }

  // Determine conversation stage based on message and history
  private determineStage(message: string, history: Message[]): string {
    const lowerMessage = message.toLowerCase();
    const historyLength = history.length;

    // If this is the first message, start with consent
    if (historyLength === 0) {
      return CONVERSATION_STAGES.CONSENT_DISCLOSURE;
    }

    // Check for escalation triggers
    if (this.shouldEscalate(message)) {
      return CONVERSATION_STAGES.ESCALATION;
    }

    // Check for appointment scheduling
    if (lowerMessage.includes('schedule') || lowerMessage.includes('appointment') || lowerMessage.includes('meet') || lowerMessage.includes('book')) {
      return CONVERSATION_STAGES.LEAD_HANDOFF;
    }

    // Check for rate questions
    if (lowerMessage.includes('rate') || lowerMessage.includes('interest') || lowerMessage.includes('payment')) {
      return CONVERSATION_STAGES.REAL_TIME_PERSONALIZATION;
    }

    // Check for compliance questions
    if (lowerMessage.includes('compliance') || lowerMessage.includes('fsra') || lowerMessage.includes('regulation')) {
      return CONVERSATION_STAGES.COMPLIANCE_DISCLAIMERS;
    }

    // Check for data handling questions
    if (lowerMessage.includes('data') || lowerMessage.includes('privacy') || lowerMessage.includes('delete') || lowerMessage.includes('opt out')) {
      return CONVERSATION_STAGES.DATA_HANDLING_OPT_OUT;
    }

    // Default progression based on conversation length
    if (historyLength < 3) {
      return CONVERSATION_STAGES.SMART_QUESTIONNAIRE;
    } else if (historyLength < 6) {
      return CONVERSATION_STAGES.REAL_TIME_PERSONALIZATION;
    } else {
      return CONVERSATION_STAGES.LEAD_HANDOFF;
    }
  }

  // Check if conversation should be escalated to human
  private shouldEscalate(message: string): boolean {
    const lowerMessage = message.toLowerCase();
    const escalationTriggers = [
      'speak to someone',
      'talk to someone',
      'human',
      'agent',
      'representative',
      'complicated',
      'complex',
      'urgent',
      'emergency',
      'parler à quelqu\'un',
      'humain',
      'agent',
      'représentant',
      'compliqué',
      'complexe',
      'urgent'
    ];

    return escalationTriggers.some(trigger => lowerMessage.includes(trigger));
  }

  // Get system prompt for current stage
  private getSystemPrompt(stage: string): string {
    return SYSTEM_PROMPTS[stage as keyof typeof SYSTEM_PROMPTS] || SYSTEM_PROMPTS[CONVERSATION_STAGES.CONSENT_DISCLOSURE];
  }

  // Parse AI response from JSON format
  private parseAIResponse(responseContent: string): AIResponse {
    try {
      const parsed = JSON.parse(responseContent);
      return {
        message: parsed.message || 'I apologize, but I\'m having trouble processing your request.',
        stage: parsed.stage || (this.context.stage as string) || CONVERSATION_STAGES.CONSENT_DISCLOSURE,
        actions: parsed.actions || [],
        collectedData: parsed.collectedData || {},
        shouldEscalate: parsed.shouldEscalate || false,
        appointmentScheduled: parsed.appointmentScheduled || false,
        consentRequired: parsed.consentRequired || false,
        questionnaireStep: parsed.questionnaireStep || this.context.questionnaireStep,
        personalizedRates: parsed.personalizedRates || null,
        nextSteps: parsed.nextSteps || [],
        complianceDisclaimers: parsed.complianceDisclaimers || []
      };
    } catch (error) {
      // Fallback if JSON parsing fails
      return {
        message: responseContent,
        stage: this.context.stage || CONVERSATION_STAGES.CONSENT_DISCLOSURE,
        actions: [],
        shouldEscalate: false,
        appointmentScheduled: false,
        consentRequired: false
      };
    }
  }

  // Log conversation to database
  private async logConversation(userMessage: string, aiResponse: string): Promise<void> {
    try {
      if (this.context.leadId) {
        await prisma.conversation.create({
          data: {
            leadId: this.context.leadId,
            sessionId: this.context.sessionId || null,
            messages: [
              { role: 'user', content: userMessage, timestamp: new Date() },
              { role: 'assistant', content: aiResponse, timestamp: new Date() }
            ],
            aiModel: process.env['OPENAI_MODEL'] || 'gpt-4',
            language: this.context.language || 'ENGLISH',
            status: 'ACTIVE'
          }
        });
      }
    } catch (error) {
      logger.error('Error logging conversation:', error);
    }
  }

  // Get current context
  getContext(): ConversationContext {
    return { ...this.context };
  }

  // Update context
  updateContext(updates: Partial<ConversationContext>): void {
    this.context = { ...this.context, ...updates };
  }

  // Create lead from collected data
  async createLead(): Promise<string | null> {
    try {
      const data = this.context.collectedData;
      
      if (!data.firstName || !data.lastName || !data.email) {
        return null;
      }

      const lead = await prisma.lead.create({
        data: {
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          phone: data.phone,
          province: data.province || 'ON',
          city: data.city || 'Toronto',
          annualIncome: data.annualIncome ? parseFloat(data.annualIncome) : null,
          employmentType: data.employmentType,
          creditScore: data.creditScore ? parseInt(data.creditScore) : null,
          downPayment: data.downPayment ? parseFloat(data.downPayment) : null,
          propertyValue: data.propertyValue ? parseFloat(data.propertyValue) : null,
          mortgageAmount: data.mortgageAmount ? parseFloat(data.mortgageAmount) : null,
          propertyType: data.propertyType,
          purchaseType: data.purchaseType,
          language: this.context.language || 'ENGLISH',
          source: 'AI_CHATBOT',
          consentGiven: this.context.consentGiven || false,
          consentDate: this.context.consentGiven ? new Date() : null
        }
      });

      this.context.leadId = lead.id;
      return lead.id;

    } catch (error) {
      logger.error('Error creating lead:', error);
      return null;
    }
  }

  // Schedule automated nurturing
  async scheduleNurturing(): Promise<void> {
    try {
      if (this.context.leadId) {
        // Schedule follow-up notifications
        await prisma.notification.create({
          data: {
            leadId: this.context.leadId,
            type: 'FOLLOW_UP',
            title: 'Your Mortgage Consultation Follow-up',
            message: 'Thank you for your interest in Metaphor Mortgages. A licensed agent will contact you within 24 hours.',
            channel: 'EMAIL',
            status: 'PENDING'
          }
        });

        this.context.followUpScheduled = true;
      }
    } catch (error) {
      logger.error('Error scheduling nurturing:', error);
    }
  }
}

export default AIAgent; 