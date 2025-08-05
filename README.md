# 🏠 Metaphor Mortgages - AI-Powered Canadian Mortgage Lead Generation System

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.0%2B-blue.svg)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18.0%2B-blue.svg)](https://reactjs.org/)

A comprehensive, AI-powered mortgage lead generation system designed specifically for Canadian mortgage brokers and lenders. Features intelligent conversation flows, real-time rate calculations, and full compliance with Canadian privacy laws (PIPEDA) and FSRA guidelines.

## 🎯 Features

### 🤖 AI-Powered Mortgage Assistant
- **Intelligent Conversation Flows**: Dynamic responses based on user input and context
- **Session Memory**: Remembers conversation history and user progress
- **Smart Qualification**: 8-step progressive questionnaire system
- **Real-time Rate Calculations**: Personalized mortgage rates based on user profile

### 🇨🇦 Canadian Mortgage Expertise
- **Stress Test Calculations**: Bank of Canada stress test compliance (5.25%)
- **CMHC Insurance**: Automatic calculation for down payments < 20%
- **GDS/TDS Ratios**: Debt service ratio analysis
- **First-Time Buyer Programs**: Special program recommendations
- **Provincial Variations**: Support for different provincial regulations

### 🔒 Privacy & Compliance
- **PIPEDA Compliant**: Full compliance with Canadian privacy laws
- **FSRA Guidelines**: Financial Services Regulatory Authority compliance
- **Consent Management**: Clear consent flows and opt-out options
- **Data Security**: Secure handling of sensitive financial information

### 💻 Technical Features
- **Modern Tech Stack**: Node.js, TypeScript, React, Express.js
- **Real-time Communication**: WebSocket support for instant responses
- **Responsive Design**: Mobile-first, professional UI
- **API-First Architecture**: RESTful APIs for easy integration
- **Database Agnostic**: Support for PostgreSQL, SQLite, and cloud databases

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ 
- npm or yarn
- Git

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/metaphor-mortgages.git
   cd metaphor-mortgages
   ```

2. **Install dependencies**
   ```bash
   npm install
   cd client && npm install --legacy-peer-deps
   cd ..
   ```

3. **Environment setup**
   ```bash
   cp env.example .env
   # Edit .env with your configuration
   ```

4. **Database setup**
   ```bash
   # For SQLite (development)
   npm run setup:sqlite
   
   # For PostgreSQL (production)
   npx prisma migrate dev
   npx prisma db seed
   ```

5. **Start the application**
   ```bash
   # Start backend (Terminal 1)
   npx ts-node src/server/simple-server.ts
   
   # Start frontend (Terminal 2)
   node serve-frontend.js
   ```

6. **Access the application**
   - Frontend: http://localhost:8080
   - Backend API: http://localhost:3001
   - Health Check: http://localhost:3001/health

## 📖 Usage

### For End Users (Mortgage Seekers)

1. **Open the application** at http://localhost:8080
2. **Start conversation** with the AI mortgage assistant
3. **Give consent** for data processing (PIPEDA compliant)
4. **Complete questionnaire** (8 smart questions):
   - First-time homebuyer status
   - Property location and value
   - Down payment amount
   - Employment and income details
   - Credit score range
   - Contact consent
5. **Receive personalized results**:
   - Custom mortgage rates
   - Monthly payment calculations
   - CMHC insurance requirements
   - Next steps and recommendations

### For Mortgage Professionals

The system generates qualified leads with:
- Complete financial profiles
- Pre-calculated affordability
- Consent for contact
- Lead scoring and prioritization
- Integration-ready data format

## 🛠️ API Documentation

### Chat Endpoint
```http
POST /api/chat
Content-Type: application/json

{
  "message": "Hello, I want to get a mortgage",
  "sessionId": "unique-session-id"
}
```

### Rate Calculator
```http
POST /api/calculate-rates
Content-Type: application/json

{
  "propertyValue": 500000,
  "downPayment": 100000,
  "creditScore": "Excellent (750+)"
}
```

### Questionnaire Steps
```http
GET /api/questionnaire/steps
```

## 🏗️ Architecture

```
├── src/
│   ├── server/
│   │   ├── index.ts              # Main server entry
│   │   ├── simple-server.ts      # Simplified server for development
│   │   ├── routes/               # API routes
│   │   ├── services/             # Business logic
│   │   ├── middleware/           # Express middleware
│   │   └── utils/                # Utilities and helpers
│   └── client/                   # React frontend (optional)
├── public/
│   └── index.html               # Main frontend interface
├── prisma/
│   ├── schema.prisma            # Database schema
│   └── seed.ts                  # Database seeding
├── serve-frontend.js            # Frontend server
└── README.md
```

## 🔧 Configuration

### Environment Variables

```env
# Database
DATABASE_URL="postgresql://user:password@localhost:5432/mortgage_leads"

# API Keys
OPENAI_API_KEY="your-openai-api-key"
SENDGRID_API_KEY="your-sendgrid-key"
TWILIO_ACCOUNT_SID="your-twilio-sid"
TWILIO_AUTH_TOKEN="your-twilio-token"

# Server
PORT=3001
JWT_SECRET="your-jwt-secret"
NODE_ENV="development"

# External Services
GOOGLE_CALENDAR_API_KEY="your-google-calendar-key"
```

### Database Configuration

The system supports multiple database configurations:

- **SQLite** (Development): Quick setup, no external dependencies
- **PostgreSQL** (Production): Full-featured, scalable database
- **Cloud Databases**: Supabase, PlanetScale, etc.

## 🧪 Testing

### Conversation Flow Testing

1. **Welcome Flow**:
   - Input: "hello"
   - Expected: Welcome message + consent request

2. **Consent Flow**:
   - Input: "yes"
   - Expected: Start questionnaire (Question 1/8)

3. **Questionnaire Flow**:
   - Complete all 8 questions
   - Expected: Personalized mortgage rates and recommendations

4. **Rate Inquiry**:
   - Input: "what are current rates?"
   - Expected: Current Canadian mortgage rates

### API Testing

```bash
# Health check
curl http://localhost:3001/health

# Chat test
curl -X POST http://localhost:3001/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message":"hello","sessionId":"test123"}'

# Rate calculation test
curl -X POST http://localhost:3001/api/calculate-rates \
  -H "Content-Type: application/json" \
  -d '{"propertyValue":500000,"downPayment":100000,"creditScore":"Excellent (750+)"}'
```

## 🚀 Deployment

### Production Deployment

1. **Environment Setup**
   ```bash
   NODE_ENV=production
   DATABASE_URL=your-production-database-url
   ```

2. **Build the application**
   ```bash
   npm run build
   ```

3. **Deploy to your platform**
   - Heroku
   - Vercel
   - AWS
   - DigitalOcean
   - Railway

### Docker Deployment

```bash
# Build and run with Docker Compose
docker-compose up --build
```

## 📊 Canadian Mortgage Regulations

### Compliance Features

- **Stress Test**: 5.25% or contract rate + 2% (whichever is higher)
- **Down Payment Requirements**:
  - Minimum 5% for properties under $500,000
  - 5% on first $500,000 + 10% on remainder for properties $500,000-$999,999
  - Minimum 20% for properties over $1,000,000
- **CMHC Insurance**: Required for down payments < 20%
- **Amortization**: Maximum 25 years for insured mortgages

### Privacy Compliance

- **PIPEDA**: Personal Information Protection and Electronic Documents Act
- **FSRA**: Financial Services Regulatory Authority guidelines
- **Consent Management**: Clear, informed consent processes
- **Data Retention**: Configurable data retention policies

## 🤝 Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/AmazingFeature`)
3. Commit your changes (`git commit -m 'Add some AmazingFeature'`)
4. Push to the branch (`git push origin feature/AmazingFeature`)
5. Open a Pull Request

## 📝 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Canadian mortgage industry best practices
- PIPEDA and FSRA compliance guidelines
- OpenAI for AI capabilities
- React and Node.js communities

## 📞 Support

For support, email support@metaphormortgages.com or create an issue in this repository.

## 🔗 Links

- [Live Demo](http://localhost:8080) (when running locally)
- [API Documentation](http://localhost:3001/api)
- [Health Check](http://localhost:3001/health)

---

**Built with ❤️ for Canadian mortgage professionals**