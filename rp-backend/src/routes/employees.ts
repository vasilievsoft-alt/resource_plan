import { Router, Response } from 'express';
import prisma from '../db';
import { authMiddleware, AuthRequest, isAdmin } from '../middleware/auth';
import { logAction, AuditActions } from '../services/audit';

const router = Router();
// Prisma is imported from db.ts

// GET /api/employees
router.get('/', async (req, res) => {
    try {
        const employees = await prisma.employee.findMany({
            include: {
                department: true,
                role: true,
                grade: true,
                erpRole: true,
                allocations: {
                    include: { project: { select: { id: true, name: true } } },
                },
            },
            orderBy: { fullName: 'asc' },
        });
        res.json(employees);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch employees' });
    }
});

// GET /api/employees/:id
router.get('/:id', async (req, res) => {
    try {
        const employee = await prisma.employee.findUnique({
            where: { id: req.params.id },
            include: {
                department: true,
                role: true,
                grade: true,
                erpRole: true,
                allocations: { include: { project: true } },
                taskAssignments: {
                    include: {
                        task: { select: { id: true, result: true, projectId: true } },
                        role: true,
                    },
                },
            },
        });
        if (!employee) return res.status(404).json({ error: 'Employee not found' });
        res.json(employee);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch employee' });
    }
});

// POST /api/employees (Только админ, либо устаревший флаг canEditEmployeeList)
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user) && !req.user?.canEditEmployeeList) {
            return res.status(403).json({ error: 'Forbidden: Нет прав на добавление сотрудников' });
        }

        const { fullName, departmentId, roleId, gradeId, erpRoleId, rate, kaitenUserId } = req.body;
        if (!fullName || !departmentId || !roleId || !gradeId) {
            return res.status(400).json({ error: 'fullName, departmentId, roleId, gradeId are required' });
        }

        const parsedKaitenUserId = kaitenUserId !== undefined && kaitenUserId !== null && String(kaitenUserId).trim() !== ''
            ? parseInt(String(kaitenUserId), 10)
            : null;

        const employee = await prisma.employee.create({
            data: {
                fullName,
                departmentId,
                roleId,
                gradeId,
                erpRoleId: erpRoleId || null,
                kaitenUserId: Number.isNaN(parsedKaitenUserId) ? null : parsedKaitenUserId,
                rate: rate ?? 100,
            },
            include: { department: true, role: true, grade: true, erpRole: true },
        });

        await logAction(req, AuditActions.EMPLOYEE_CREATE, 'employee', employee.id, { fullName });
        res.status(201).json(employee);
    } catch (error) {
        console.error('Create employee error:', error);
        res.status(500).json({ error: 'Failed to create employee' });
    }
});

// PUT /api/employees/:id
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user) && !req.user?.canEditEmployeeList) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const { fullName, departmentId, roleId, gradeId, erpRoleId, rate, kaitenUserId } = req.body;
        const parsedKaitenUserId = kaitenUserId !== undefined && kaitenUserId !== null && String(kaitenUserId).trim() !== ''
            ? parseInt(String(kaitenUserId), 10)
            : null;
        const employee = await prisma.employee.update({
            where: { id: req.params.id },
            data: {
                fullName,
                departmentId,
                roleId,
                gradeId,
                erpRoleId: erpRoleId !== undefined ? (erpRoleId || null) : undefined,
                kaitenUserId: kaitenUserId !== undefined
                    ? (Number.isNaN(parsedKaitenUserId) ? null : parsedKaitenUserId)
                    : undefined,
                rate,
            },
            include: { department: true, role: true, grade: true, erpRole: true },
        });

        await logAction(req, AuditActions.EMPLOYEE_UPDATE, 'employee', employee.id, { fullName });
        res.json(employee);
    } catch (error) {
        console.error('Update employee error:', error);
        res.status(500).json({ error: 'Failed to update employee' });
    }
});

// DELETE /api/employees/:id
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user) && !req.user?.canEditEmployeeList) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.employee.delete({ where: { id: req.params.id } });
        await logAction(req, AuditActions.EMPLOYEE_DELETE, 'employee', req.params.id);
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete employee' });
    }
});

export default router;
