# 🚀 Mortgage Lead System Setup Guide

## 📋 Prerequisites

Before starting, make sure you have the following installed:
- **Node.js** (v18 or higher)
- **npm** (v8 or higher)
- **Docker** and **Docker Compose** (for database)
- **PostgreSQL** (if not using Docker)

## 🛠️ Quick Setup

### 1. Install Dependencies

```bash
# Install root dependencies
npm install

# Install client dependencies
cd client
npm install
cd ..
```

### 2. Environment Configuration

```bash
# Copy environment file
cp env.example .env

# Edit the .env file with your API keys
# You'll need to add:
# - OpenAI API key
# - SendGrid API key (optional)
# - Twilio credentials (optional)
# - Google Calendar credentials (optional)
```

### 3. Database Setup

#### Option A: Using Docker (Recommended)

```bash
# Start PostgreSQL and Redis with Docker
docker-compose up -d postgres redis

# Wait for database to be ready (about 30 seconds)
# Then run migrations and seed
npm run db:migrate
npm run db:seed
```

#### Option B: Using Local PostgreSQL

```bash
# Create database
createdb mortgage_leads

# Run migrations and seed
npm run db:migrate
npm run db:seed
```

### 4. Start Development Servers

```bash
# Start both frontend and backend
npm run dev

# Or start them separately:
# Backend only
npm run dev:server

# Frontend only  
npm run dev:client
```

## 🔑 Default Login Credentials

After running the seed script, you can log in with:

### Admin Access
- **Email**: `admin@mortgageleads.com`
- **Password**: `admin123`

### Agent Access
- **Email**: `agent1@mortgageleads.com`
- **Password**: `agent123`
- **Email**: `agent2@mortgageleads.com`
- **Password**: `agent123`

⚠️ **IMPORTANT**: Change these passwords in production!

## 🌐 Access Points

- **Frontend (Chat)**: http://localhost:3000
- **Admin Dashboard**: http://localhost:3000/admin
- **Backend API**: http://localhost:3001/api
- **Health Check**: http://localhost:3001/health

## 🔧 Configuration Options

### Required API Keys

1. **OpenAI API Key** (Required for AI chatbot)
   - Get from: https://platform.openai.com/api-keys
   - Add to `.env`: `OPENAI_API_KEY=your_key_here`

2. **SendGrid API Key** (Optional for email notifications)
   - Get from: https://app.sendgrid.com/settings/api_keys
   - Add to `.env`: `SENDGRID_API_KEY=your_key_here`

3. **Twilio Credentials** (Optional for SMS)
   - Get from: https://console.twilio.com/
   - Add to `.env`: `TWILIO_ACCOUNT_SID=your_sid_here`

4. **Google Calendar** (Optional for appointments)
   - Set up OAuth 2.0 credentials
   - Add to `.env`: `GOOGLE_CLIENT_ID=your_client_id`

### Feature Flags

You can enable/disable features in `.env`:

```env
ENABLE_SMS_NOTIFICATIONS=false
ENABLE_GOOGLE_CALENDAR=true
ENABLE_CALENDLY=false
ENABLE_ANALYTICS=true
ENABLE_MULTI_LANGUAGE=true
```

## 🐳 Docker Deployment

For production deployment:

```bash
# Build and start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

## 📊 Database Management

```bash
# View database in browser
npm run db:studio

# Reset database
npm run db:migrate:reset

# Add new migrations
npx prisma migrate dev --name your_migration_name
```

## 🧪 Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run E2E tests
npm run test:e2e

# Generate coverage report
npm run test:coverage
```

## 🔍 Troubleshooting

### Common Issues

1. **Database Connection Error**
   ```bash
   # Check if PostgreSQL is running
   docker-compose ps
   
   # Restart database
   docker-compose restart postgres
   ```

2. **Port Already in Use**
   ```bash
   # Check what's using the port
   lsof -i :3000
   lsof -i :3001
   
   # Kill the process or change ports in .env
   ```

3. **Socket Connection Issues**
   - Check if backend is running on port 3001
   - Verify CORS settings in backend
   - Check browser console for errors

4. **AI Chatbot Not Working**
   - Verify OpenAI API key is set
   - Check API key has sufficient credits
   - Review backend logs for errors

### Logs

```bash
# Backend logs
npm run dev:server

# Docker logs
docker-compose logs api

# Database logs
docker-compose logs postgres
```

## 📈 Production Checklist

Before deploying to production:

- [ ] Change default admin passwords
- [ ] Set strong JWT secrets
- [ ] Configure proper CORS origins
- [ ] Set up SSL certificates
- [ ] Configure production database
- [ ] Set up monitoring and logging
- [ ] Configure backup strategy
- [ ] Test all integrations
- [ ] Set up CI/CD pipeline

## 🆘 Support

If you encounter issues:

1. Check the logs for error messages
2. Verify all environment variables are set
3. Ensure database is running and accessible
4. Test API endpoints directly
5. Check browser console for frontend errors

## 📚 Next Steps

Once the system is running:

1. **Customize the AI prompts** in `src/server/services/aiAgent.ts`
2. **Add your branding** to the frontend components
3. **Configure email templates** in `src/server/services/notificationService.ts`
4. **Set up analytics** with your preferred tracking service
5. **Integrate with your CRM** if needed
6. **Add more features** like document upload, advanced reporting, etc.

---

**🎉 You're all set! The mortgage lead system is ready to generate leads and help your business grow.** 