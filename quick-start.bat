@echo off
echo 🚀 Starting Metaphor Mortgages Setup...
echo.

REM Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo ❌ Node.js is not installed. Please install Node.js v18 or higher.
    pause
    exit /b 1
)

REM Check if npm is installed
npm --version >nul 2>&1
if errorlevel 1 (
    echo ❌ npm is not installed. Please install npm.
    pause
    exit /b 1
)

echo ✅ Prerequisites check passed
echo.

REM Install dependencies
echo 📦 Installing dependencies...
call npm install

echo 📦 Installing client dependencies...
cd client
call npm install
cd ..

echo ✅ Dependencies installed
echo.

REM Create .env file if it doesn't exist
if not exist .env (
    echo 🔧 Creating environment file...
    copy env.example .env
    echo ✅ Environment file created
    echo ⚠️  Please edit .env file with your API keys before continuing
    echo.
    echo Required API keys:
    echo - OPENAI_API_KEY (get from https://platform.openai.com/api-keys)
    echo - SENDGRID_API_KEY (optional, for email notifications)
    echo - TWILIO_ACCOUNT_SID (optional, for SMS)
    echo.
    pause
)

REM Check if Docker is available
docker --version >nul 2>&1
if errorlevel 1 (
    echo ⚠️  Docker not found. You'll need to install PostgreSQL manually.
    echo    Or install Docker from: https://docs.docker.com/get-docker/
    echo.
    echo Please ensure PostgreSQL is running on localhost:5432
    echo Database name: metaphor_mortgages
    echo Username: mortgage_user
    echo Password: mortgage_password
    echo.
    pause
) else (
    echo 🐳 Starting database with Docker...
    docker-compose up -d postgres redis
    
    echo ⏳ Waiting for database to be ready...
    timeout /t 30 /nobreak >nul
)

REM Run database migrations
echo 🗄️  Setting up database...
call npm run db:migrate

REM Seed database
echo 🌱 Seeding database with sample data...
call npm run db:seed

echo.
echo 🎉 Metaphor Mortgages setup completed successfully!
echo.
echo 📋 Metaphor Mortgages Login Credentials:
echo Admin: mtgwrite05@gmail.com / metaphor_admin_2024
echo Agent 1: agent1@metaphormortgages.com / metaphor_agent_2024
echo Agent 2: agent2@metaphormortgages.com / metaphor_agent_2024
echo.
echo 🌐 Access Points:
echo Frontend (Chat): http://localhost:3000
echo Admin Dashboard: http://localhost:3000/admin
echo Backend API: http://localhost:3001/api
echo.
echo 🚀 Starting Metaphor Mortgages development servers...
echo Press Ctrl+C to stop the servers
echo.

REM Start development servers
call npm run dev 