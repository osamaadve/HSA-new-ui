#!/bin/bash

# HSA System Development Environment Setup Script
# This script sets up the complete development environment

set -e  # Exit on any error

echo "🛠️  HSA System Development Environment Setup"
echo "============================================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Helper functions
print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

print_header() {
    echo -e "\n${BLUE}=== $1 ===${NC}"
}

# Check if we're on Windows (Git Bash/WSL)
if [[ "$OSTYPE" == "msys" ]] || [[ "$OSTYPE" == "win32" ]]; then
    print_info "Detected Windows environment"
    IS_WINDOWS=true
else
    IS_WINDOWS=false
fi

# Check prerequisites
print_header "Checking Prerequisites"

# Check Node.js
if ! command -v node &> /dev/null; then
    print_error "Node.js is not installed. Please install Node.js 18+ from https://nodejs.org/"
    exit 1
fi

NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    print_error "Node.js version 18+ required. Current: $(node --version)"
    exit 1
fi
print_success "Node.js found: $(node --version)"

# Check npm
if ! command -v npm &> /dev/null; then
    print_error "npm is not installed"
    exit 1
fi
print_success "npm found: $(npm --version)"

# Check Git
if ! command -v git &> /dev/null; then
    print_error "Git is not installed. Please install Git from https://git-scm.com/"
    exit 1
fi
print_success "Git found: $(git --version | head -n1)"

# Go to project root
cd "$(dirname "$0")/.." 

# Install global dependencies
print_header "Installing Global Dependencies"

print_info "Installing Supabase CLI..."
npm install -g @supabase/cli

if [ $? -eq 0 ]; then
    print_success "Supabase CLI installed: $(supabase --version 2>/dev/null || echo 'installed')"
else
    print_error "Failed to install Supabase CLI"
    exit 1
fi

# Install project dependencies
print_header "Installing Project Dependencies"

print_info "Installing root dependencies..."
npm install

if [ $? -eq 0 ]; then
    print_success "Root dependencies installed"
else
    print_error "Failed to install root dependencies"
    exit 1
fi

print_info "Installing admin app dependencies..."
cd apps/admin
npm install

if [ $? -eq 0 ]; then
    print_success "Admin app dependencies installed"
else
    print_error "Failed to install admin app dependencies"
    exit 1
fi

cd ../..

# Setup environment files
print_header "Setting Up Environment Files"

# Supabase environment
if [ ! -f "supabase/.env" ]; then
    print_info "Creating Supabase environment file..."
    cp supabase/.env.example supabase/.env
    print_success "Created supabase/.env from template"
    print_warning "Please edit supabase/.env with your actual Supabase credentials"
else
    print_info "Supabase .env file already exists"
fi

# Admin app environment
if [ ! -f "apps/admin/.env.local" ]; then
    print_info "Creating admin app environment file..."
    cp apps/admin/.env.local.example apps/admin/.env.local
    print_success "Created apps/admin/.env.local from template"
    print_warning "Please edit apps/admin/.env.local with your actual configuration"
else
    print_info "Admin app .env.local file already exists"
fi

# Initialize Supabase
print_header "Initializing Supabase"

cd supabase

if [ ! -f "config.toml" ]; then
    print_error "Supabase config.toml not found. This should exist in the repository."
    exit 1
fi

print_info "Starting Supabase for the first time..."
supabase start

if [ $? -eq 0 ]; then
    print_success "Supabase initialized and started successfully"
    
    # Get Supabase credentials
    SUPABASE_URL=$(supabase status | grep "API URL" | awk '{print $3}')
    SUPABASE_ANON_KEY=$(supabase status | grep "anon key" | awk '{print $3}')
    SUPABASE_SERVICE_KEY=$(supabase status | grep "service_role key" | awk '{print $3}')
    
    print_info "Updating environment files with local Supabase credentials..."
    
    # Update Supabase .env
    sed -i.bak "s|SUPABASE_URL=.*|SUPABASE_URL=$SUPABASE_URL|" .env
    sed -i.bak "s|SUPABASE_ANON_KEY=.*|SUPABASE_ANON_KEY=$SUPABASE_ANON_KEY|" .env
    sed -i.bak "s|SUPABASE_SERVICE_ROLE_KEY=.*|SUPABASE_SERVICE_ROLE_KEY=$SUPABASE_SERVICE_KEY|" .env
    
    # Update admin app .env.local
    sed -i.bak "s|NEXT_PUBLIC_SUPABASE_URL=.*|NEXT_PUBLIC_SUPABASE_URL=$SUPABASE_URL|" ../apps/admin/.env.local
    sed -i.bak "s|NEXT_PUBLIC_SUPABASE_ANON_KEY=.*|NEXT_PUBLIC_SUPABASE_ANON_KEY=$SUPABASE_ANON_KEY|" ../apps/admin/.env.local
    sed -i.bak "s|SUPABASE_SERVICE_ROLE_KEY=.*|SUPABASE_SERVICE_ROLE_KEY=$SUPABASE_SERVICE_KEY|" ../apps/admin/.env.local
    
    # Clean up backup files
    rm -f .env.bak ../apps/admin/.env.local.bak
    
    print_success "Environment files updated with local Supabase credentials"
else
    print_error "Failed to start Supabase"
    exit 1
fi

# Apply database schema
print_header "Setting Up Database Schema"

print_info "Applying database migrations..."
supabase db reset

if [ $? -eq 0 ]; then
    print_success "Database schema applied successfully"
else
    print_error "Failed to apply database schema"
    exit 1
fi

print_info "Running database validation..."
VALIDATION_OUTPUT=$(supabase db shell -c "SELECT * FROM validate_deployment();" 2>/dev/null)
VALIDATION_PASSES=$(echo "$VALIDATION_OUTPUT" | grep -c "PASS" || echo "0")

if [ "$VALIDATION_PASSES" -ge "5" ]; then
    print_success "Database validation passed ($VALIDATION_PASSES/6 checks)"
else
    print_warning "Database validation had some issues ($VALIDATION_PASSES/6 checks passed)"
fi

cd ..

# Setup Git hooks (optional)
print_header "Setting Up Git Hooks"

if [ ! -f ".git/hooks/pre-commit" ]; then
    print_info "Setting up pre-commit hook..."
    cat > .git/hooks/pre-commit << 'EOF'
#!/bin/sh
echo "Running pre-commit checks..."

# Run linting
cd apps/admin
npm run lint
if [ $? -ne 0 ]; then
    echo "❌ Linting failed"
    exit 1
fi

# Run type checking
npm run type-check
if [ $? -ne 0 ]; then
    echo "❌ Type checking failed"
    exit 1
fi

echo "✅ Pre-commit checks passed"
EOF
    chmod +x .git/hooks/pre-commit
    print_success "Pre-commit hook installed"
else
    print_info "Pre-commit hook already exists"
fi

# Create useful scripts
print_header "Creating Utility Scripts"

# Create start script
cat > scripts/start-dev.sh << 'EOF'
#!/bin/bash
echo "🚀 Starting HSA Development Environment..."

# Start Supabase
cd supabase
supabase start
echo "✅ Supabase started"

# Start admin app in background
cd ../apps/admin
npm run dev &
ADMIN_PID=$!
echo "✅ Admin app starting at http://localhost:3000"

echo ""
echo "🔗 Development URLs:"
echo "====================="
echo "📊 Supabase Studio: http://localhost:54323"
echo "🔧 Admin Dashboard: http://localhost:3000"
echo "🏢 Demo Tenant: http://demo.localhost:3000"
echo "🏢 TechCorp Tenant: http://techcorp.localhost:3000"
echo ""
echo "Press Ctrl+C to stop all services"

# Wait for interrupt
trap "echo 'Stopping services...'; kill $ADMIN_PID; cd ../../supabase; supabase stop; exit" INT
wait
EOF

chmod +x scripts/start-dev.sh

# Create stop script
cat > scripts/stop-dev.sh << 'EOF'
#!/bin/bash
echo "🛑 Stopping HSA Development Environment..."

# Stop Supabase
cd supabase
supabase stop
echo "✅ Supabase stopped"

# Kill any remaining processes
pkill -f "next-server"
echo "✅ Admin app stopped"

echo "🛑 All services stopped"
EOF

chmod +x scripts/stop-dev.sh

print_success "Utility scripts created in scripts/ directory"

# Final setup validation
print_header "Final Validation"

print_info "Testing admin app build..."
cd apps/admin
npm run build > /tmp/build.log 2>&1

if [ $? -eq 0 ]; then
    print_success "Admin app builds successfully"
else
    print_error "Admin app build failed"
    cat /tmp/build.log
fi

cd ../..

# Final report
print_header "Setup Complete! 🎉"

echo -e "\n📋 What was set up:"
echo "==================="
echo "✅ Node.js and npm validated"
echo "✅ Supabase CLI installed"
echo "✅ Project dependencies installed"
echo "✅ Environment files created"
echo "✅ Local Supabase initialized"
echo "✅ Database schema applied"
echo "✅ Git hooks configured"
echo "✅ Utility scripts created"

echo -e "\n🚀 Quick Start Commands:"
echo "========================"
echo "# Start development environment"
echo "./scripts/start-dev.sh"
echo ""
echo "# Run tests"
echo "./scripts/test-deployment.sh"
echo ""
echo "# Stop all services"  
echo "./scripts/stop-dev.sh"

echo -e "\n🔗 Development URLs:"
echo "===================="
echo "📊 Supabase Studio: http://localhost:54323"
echo "🔧 Admin Dashboard: http://localhost:3000"
echo "🏢 Demo Tenant: http://demo.localhost:3000"
echo "🏢 TechCorp Tenant: http://techcorp.localhost:3000"

echo -e "\n📁 Important Files to Edit:"
echo "==========================="
echo "📄 supabase/.env - Supabase credentials"
echo "📄 apps/admin/.env.local - Admin app configuration"

echo -e "\n📚 Next Steps:"
echo "==============="
echo "1. Review and edit environment files if needed"
echo "2. Run './scripts/start-dev.sh' to start development"
echo "3. Visit http://localhost:3000 to see the admin dashboard"
echo "4. Visit http://localhost:54323 to explore the database"
echo "5. Read DEPLOYMENT.md for production deployment guide"

print_success "HSA Development environment is ready! Happy coding! 🎯"
