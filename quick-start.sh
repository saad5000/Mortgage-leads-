#!/bin/bash

echo "🚀 Starting Mortgage Lead System Setup..."
echo ""

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js v18 or higher."
    exit 1
fi

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed. Please install npm."
    exit 1
fi

# Check if Docker is installed (optional)
if ! command -v docker &> /dev/null; then
    echo "⚠️  Docker not found. You'll need to install PostgreSQL manually."
    echo "   Or install Docker from: https://docs.docker.com/get-docker/"
fi

echo "✅ Prerequisites check passed"
echo ""

# Install dependencies
echo "📦 Installing dependencies..."
npm install

echo "📦 Installing client dependencies..."
cd client
npm install
cd ..

echo "✅ Dependencies installed"
echo ""

# Create .env file if it doesn't exist
if [ ! -f .env ]; then
    echo "🔧 Creating environment file..."
    cp env.example .env
    echo "✅ Environment file created"
    echo "⚠️  Please edit .env file with your API keys before continuing"
    echo ""
    echo "Required API keys:"
    echo "- OPENAI_API_KEY (get from https://platform.openai.com/api-keys)"
    echo "- SENDGRID_API_KEY (optional, for email notifications)"
    echo "- TWILIO_ACCOUNT_SID (optional, for SMS)"
    echo ""
    read -p "Press Enter after you've configured your .env file..."
fi

# Start database with Docker if available
if command -v docker &> /dev/null; then
    echo "🐳 Starting database with Docker..."
    docker-compose up -d postgres redis
    
    echo "⏳ Waiting for database to be ready..."
    sleep 30
else
    echo "⚠️  Docker not available. Please ensure PostgreSQL is running on localhost:5432"
    echo "   Database name: mortgage_leads"
    echo "   Username: mortgage_user"
    echo "   Password: mortgage_password"
    echo ""
    read -p "Press Enter when PostgreSQL is ready..."
fi

# Run database migrations
echo "🗄️  Setting up database..."
npm run db:migrate

# Seed database
echo "🌱 Seeding database with sample data..."
npm run db:seed

echo ""
echo "🎉 Setup completed successfully!"
echo ""
echo "📋 Login Credentials:"
echo "Admin: admin@mortgageleads.com / admin123"
echo "Agent 1: agent1@mortgageleads.com / agent123"
echo "Agent 2: agent2@mortgageleads.com / agent123"
echo ""
echo "🌐 Access Points:"
echo "Frontend (Chat): http://localhost:3000"
echo "Admin Dashboard: http://localhost:3000/admin"
echo "Backend API: http://localhost:3001/api"
echo ""
echo "🚀 Starting development servers..."
echo "Press Ctrl+C to stop the servers"
echo ""

# Start development servers
npm run dev 