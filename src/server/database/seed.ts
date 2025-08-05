import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Starting database seed...');

  // Create admin user for Metaphor Mortgages
  const adminPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'metaphor_admin_2024', 12);
  
  const adminUser = await prisma.user.upsert({
    where: { email: process.env.ADMIN_EMAIL || 'mtgwrite05@gmail.com' },
    update: {},
    create: {
      email: process.env.ADMIN_EMAIL || 'mtgwrite05@gmail.com',
      password: adminPassword,
      firstName: process.env.ADMIN_FIRST_NAME || 'Metaphor',
      lastName: process.env.ADMIN_LAST_NAME || 'Admin',
      role: 'ADMIN',
      isActive: true
    }
  });

  console.log('✅ Admin user created:', adminUser.email);

  // Create sample agent users for Metaphor Mortgages
  const agentPassword = await bcrypt.hash('metaphor_agent_2024', 12);
  
  const agent1 = await prisma.user.upsert({
    where: { email: 'agent1@metaphormortgages.com' },
    update: {},
    create: {
      email: 'agent1@metaphormortgages.com',
      password: agentPassword,
      firstName: 'John',
      lastName: 'Smith',
      role: 'AGENT',
      isActive: true
    }
  });

  const agent2 = await prisma.user.upsert({
    where: { email: 'agent2@metaphormortgages.com' },
    update: {},
    create: {
      email: 'agent2@metaphormortgages.com',
      password: agentPassword,
      firstName: 'Sarah',
      lastName: 'Johnson',
      role: 'AGENT',
      isActive: true
    }
  });

  console.log('✅ Agent users created');

  // Create sample leads
  const sampleLeads = [
    {
      firstName: 'Michael',
      lastName: 'Brown',
      email: 'michael.brown@email.com',
      phone: '+1-416-555-0101',
      province: 'ON',
      city: 'Toronto',
      status: 'NEW',
      priority: 'HIGH',
      purchaseType: 'FIRST_TIME_BUYER',
      propertyType: 'DETACHED_HOUSE',
      annualIncome: 85000,
      downPayment: 50000,
      propertyValue: 750000,
      mortgageAmount: 700000,
      language: 'ENGLISH',
      source: 'AI_CHATBOT',
      consentGiven: true,
      consentDate: new Date()
    },
    {
      firstName: 'Emily',
      lastName: 'Davis',
      email: 'emily.davis@email.com',
      phone: '+1-604-555-0202',
      province: 'BC',
      city: 'Vancouver',
      status: 'CONTACTED',
      priority: 'MEDIUM',
      purchaseType: 'REFINANCE',
      propertyType: 'CONDOMINIUM',
      annualIncome: 95000,
      downPayment: 100000,
      propertyValue: 650000,
      mortgageAmount: 550000,
      language: 'ENGLISH',
      source: 'AI_CHATBOT',
      consentGiven: true,
      consentDate: new Date()
    },
    {
      firstName: 'David',
      lastName: 'Wilson',
      email: 'david.wilson@email.com',
      phone: '+1-403-555-0303',
      province: 'AB',
      city: 'Calgary',
      status: 'QUALIFIED',
      priority: 'URGENT',
      purchaseType: 'INVESTMENT',
      propertyType: 'TOWNHOUSE',
      annualIncome: 120000,
      downPayment: 80000,
      propertyValue: 550000,
      mortgageAmount: 470000,
      language: 'ENGLISH',
      source: 'AI_CHATBOT',
      consentGiven: true,
      consentDate: new Date()
    },
    {
      firstName: 'Sophie',
      lastName: 'Martin',
      email: 'sophie.martin@email.com',
      phone: '+1-514-555-0404',
      province: 'QC',
      city: 'Montreal',
      status: 'APPOINTMENT_SCHEDULED',
      priority: 'HIGH',
      purchaseType: 'MOVE_UP',
      propertyType: 'SEMI_DETACHED',
      annualIncome: 78000,
      downPayment: 60000,
      propertyValue: 680000,
      mortgageAmount: 620000,
      language: 'FRENCH',
      source: 'AI_CHATBOT',
      consentGiven: true,
      consentDate: new Date()
    }
  ];

  for (const leadData of sampleLeads) {
    await prisma.lead.upsert({
      where: { email: leadData.email },
      update: {},
      create: {
        ...leadData,
        assignedAgentId: Math.random() > 0.5 ? agent1.id : agent2.id
      }
    });
  }

  console.log('✅ Sample leads created');

  // Create sample appointments
  const sampleAppointments = [
    {
      title: 'Mortgage Consultation - Michael Brown',
      description: 'First-time homebuyer consultation',
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000), // Tomorrow
      endTime: new Date(Date.now() + 24 * 60 * 60 * 1000 + 60 * 60 * 1000), // Tomorrow + 1 hour
      duration: 60,
      location: 'Virtual Meeting',
      meetingType: 'VIRTUAL',
      status: 'SCHEDULED',
      leadId: (await prisma.lead.findFirst({ where: { email: 'michael.brown@email.com' } }))?.id,
      agentId: agent1.id
    },
    {
      title: 'Refinance Discussion - Emily Davis',
      description: 'Refinancing consultation',
      startTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000), // Day after tomorrow
      endTime: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 45 * 60 * 1000), // Day after tomorrow + 45 min
      duration: 45,
      location: 'Office Meeting',
      meetingType: 'IN_PERSON',
      status: 'CONFIRMED',
      leadId: (await prisma.lead.findFirst({ where: { email: 'emily.davis@email.com' } }))?.id,
      agentId: agent2.id
    }
  ];

  for (const appointmentData of sampleAppointments) {
    if (appointmentData.leadId) {
      await prisma.appointment.upsert({
        where: { id: appointmentData.leadId + '_appointment' },
        update: {},
        create: appointmentData
      });
    }
  }

  console.log('✅ Sample appointments created');

  // Create sample conversations
  const sampleConversations = [
    {
      leadId: (await prisma.lead.findFirst({ where: { email: 'michael.brown@email.com' } }))?.id,
      messages: [
        {
          role: 'user',
          content: 'Hi, I\'m looking to buy my first home in Toronto. Can you help me?',
          timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000)
        },
        {
          role: 'assistant',
          content: 'Hello! I\'d be happy to help you with your first home purchase in Toronto. I\'m your Canadian mortgage expert. To get started, could you tell me a bit about your financial situation? What\'s your annual income and how much do you have saved for a down payment?',
          timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000 + 30 * 1000)
        },
        {
          role: 'user',
          content: 'I make about $85,000 per year and have $50,000 saved for a down payment.',
          timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000 + 60 * 1000)
        },
        {
          role: 'assistant',
          content: 'Great! With your income and down payment, you could potentially qualify for a home around $750,000. As a first-time buyer, you\'ll need at least 5% down payment, which you have covered. Would you like to schedule a consultation with one of our mortgage specialists to discuss your options in detail?',
          timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000 + 90 * 1000)
        }
      ],
      aiModel: 'gpt-4',
      language: 'ENGLISH',
      status: 'ACTIVE'
    }
  ];

  for (const conversationData of sampleConversations) {
    if (conversationData.leadId) {
      await prisma.conversation.upsert({
        where: { id: conversationData.leadId + '_conversation' },
        update: {},
        create: conversationData
      });
    }
  }

  console.log('✅ Sample conversations created');

  console.log('🎉 Database seeding completed successfully!');
  console.log('');
  console.log('📋 Metaphor Mortgages Login Credentials:');
  console.log('Admin: mtgwrite05@gmail.com / metaphor_admin_2024');
  console.log('Agent 1: agent1@metaphormortgages.com / metaphor_agent_2024');
  console.log('Agent 2: agent2@metaphormortgages.com / metaphor_agent_2024');
  console.log('');
  console.log('⚠️  Remember to change these passwords in production!');
}

main()
  .catch((e) => {
    console.error('❌ Error seeding database:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  }); 