@echo off
echo 🚀 Quick Setup with SQLite Database
echo.

echo 📦 Installing SQLite dependencies...
npm install better-sqlite3

echo 🔧 Setting up SQLite database...
copy prisma\schema.sqlite.prisma prisma\schema.prisma

echo 🗄️  Pushing database schema...
npx prisma db push

echo 🌱 Seeding database...
npx prisma db seed

echo ✅ Setup complete! Starting servers...
echo.
echo 🌐 Access Points:
echo Frontend: http://localhost:3000
echo Backend API: http://localhost:3001/api
echo.
echo 📊 Admin Login:
echo Email: mtgwrite05@gmail.com
echo Password: metaphor_admin_2024
echo.

npm run dev 