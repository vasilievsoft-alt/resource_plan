import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import prisma from './db';

import authRouter from './routes/auth';
import departmentsRouter from './routes/departments';
import employeesRouter from './routes/employees';
import projectsRouter from './routes/projects';
import tasksRouter from './routes/tasks';
import allocationsRouter from './routes/allocations';
import analyticsRouter from './routes/analytics';
import epicsRouter from './routes/epics';
import rolesRouter from './routes/roles';
import erpRolesRouter from './routes/erp-roles';
import stagesRouter from './routes/stages';
import adminRouter from './routes/admin';
import kaitenRouter from './routes/kaiten';

dotenv.config();

const app = express();
// Prisma is imported from db.ts
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRouter);
app.use('/api/departments', departmentsRouter);
app.use('/api/employees', employeesRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/allocations', allocationsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/epics', epicsRouter);
app.use('/api/roles', rolesRouter);
app.use('/api/erp-roles', erpRolesRouter);
app.use('/api/stages', stagesRouter);
app.use('/api/admin', adminRouter);
app.use('/api/kaiten', kaitenRouter);

// Error handler
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
    console.error('Error:', err.message);
    res.status(500).json({ error: err.message || 'Internal Server Error' });
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Backend API running on http://localhost:${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
    await prisma.$disconnect();
    process.exit(0);
});

export { prisma }; // Keep for backward compatibility if needed, but prefer direct import from db.ts
