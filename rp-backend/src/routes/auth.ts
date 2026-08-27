import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../db';
import { logAction, AuditActions } from '../services/audit';

const router = Router();
// Prisma is imported from db.ts

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
    try {
        const { login, password } = req.body;

        if (!login || !password) {
            return res.status(400).json({ error: 'Login and password are required' });
        }

        const user = await prisma.user.findUnique({ where: { login } });

        // Псевдо-AUTH request для журнала аудита (пользователь ещё не аутентифицирован)
        const auditReq: any = { ip: req.ip, ips: req.ips, user: user ? { id: user.id, login: user.login } : undefined };

        const isPasswordValid = user ? await bcrypt.compare(password, user.passwordHash) : false;
        if (!user || !isPasswordValid) {
            await logAction(auditReq, AuditActions.LOGIN_FAILED, 'user', login, { reason: !user ? 'unknown_login' : 'bad_password' });
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        await logAction(auditReq, AuditActions.LOGIN_SUCCESS, 'user', user.id);

        const token = jwt.sign(
            {
                id: user.id,
                login: user.login,
                role: user.role,
                isSuperadmin: user.isSuperadmin,
                canEditProjectList: user.canEditProjectList,
                canEditEmployeeList: user.canEditEmployeeList,
            },
            process.env.JWT_SECRET || 'secret',
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                id: user.id,
                login: user.login,
                role: user.role,
                isSuperadmin: user.isSuperadmin,
                canEditProjectList: user.canEditProjectList,
                canEditEmployeeList: user.canEditEmployeeList,
            },
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// GET /api/auth/me - Get current user info
router.get('/me', async (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.status(401).json({ error: 'No token' });

    try {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret') as any;

        const user = await prisma.user.findUnique({
            where: { id: decoded.id },
            include: {
                projectAccess: { include: { project: { select: { id: true, name: true } } } },
                departmentAccess: { include: { department: { select: { id: true, name: true } } } },
            },
        });

        if (!user) return res.status(404).json({ error: 'User not found' });

        res.json({
            id: user.id,
            login: user.login,
            role: user.role,
            isSuperadmin: user.isSuperadmin,
            canEditProjectList: user.canEditProjectList,
            canEditEmployeeList: user.canEditEmployeeList,
            projectAccess: user.projectAccess,
            departmentAccess: user.departmentAccess,
        });
    } catch (error) {
        res.status(401).json({ error: 'Invalid token' });
    }
});

export default router;
