# Resource Planning Backend

## Quick Start (Development)

### 1. Start PostgreSQL (via Docker)
```bash
docker-compose up -d postgres
```

### 2. Install Dependencies
```bash
cd rp-backend
npm install
```

### 3. Setup Database
```bash
# Generate Prisma Client
npm run db:generate

# Run migrations & create tables
npm run db:push

# Seed initial data
npm run db:seed
```

### 4. Start Development Server
```bash
npm run dev
```

API will be available at: `http://localhost:3001`

## API Endpoints

### Auth
- `POST /api/auth/login` - Login (body: `{ login, password }`)
- `GET /api/auth/me` - Get current user (requires Bearer token)

### Departments
- `GET /api/departments` - List all
- `GET /api/departments/:id` - Get with employees
- `POST /api/departments` - Create (superadmin)
- `PUT /api/departments/:id` - Update (superadmin)
- `DELETE /api/departments/:id` - Delete (superadmin)

### Employees
- `GET /api/employees` - List all with allocations
- `POST /api/employees` - Create (requires permission)
- `PUT /api/employees/:id` - Update
- `DELETE /api/employees/:id` - Delete

### Projects
- `GET /api/projects` - List all
- `GET /api/projects/:id` - Get with tasks
- `GET /api/projects/:id/wbs` - Get WBS (tasks tree)
- `POST /api/projects` - Create (requires permission)
- `PUT /api/projects/:id` - Update
- `DELETE /api/projects/:id` - Delete

### Tasks
- `POST /api/tasks` - Create task with department details
- `PUT /api/tasks/:id` - Update task
- `DELETE /api/tasks/:id` - Delete task

### Allocations (Monthly Planning)
- `GET /api/allocations?departmentId=X&year=2024` - Get allocations
- `POST /api/allocations` - Upsert allocation

### Analytics
- `GET /api/analytics/capacity-vs-load?departmentId=X&year=2024` - Capacity chart data
- `GET /api/analytics/dictionaries` - Roles & Grades

## Default Users
- **Superadmin**: `admin` / `admin`
- **Regular PM**: `pm_user` / `user123` (has WBS access to ERP project)

## Full Docker Deployment
```bash
# From project root
docker-compose up -d
```
This starts both PostgreSQL and the Backend API.
