import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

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

// POST /api/employees (Requires canEditEmployeeList)
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.isSuperadmin && !req.user?.canEditEmployeeList) {
            return res.status(403).json({ error: 'Forbidden: No permission to add employees' });
        }

        const { fullName, departmentId, roleId, gradeId, erpRoleId, rate } = req.body;
        if (!fullName || !departmentId || !roleId || !gradeId) {
            return res.status(400).json({ error: 'fullName, departmentId, roleId, gradeId are required' });
        }

        const employee = await prisma.employee.create({
            data: {
                fullName,
                departmentId,
                roleId,
                gradeId,
                erpRoleId: erpRoleId || null,
                rate: rate ?? 100,
            },
            include: { department: true, role: true, grade: true, erpRole: true },
        });
        res.status(201).json(employee);
    } catch (error) {
        console.error('Create employee error:', error);
        res.status(500).json({ error: 'Failed to create employee' });
    }
});

// PUT /api/employees/:id
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.isSuperadmin && !req.user?.canEditEmployeeList) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const { fullName, departmentId, roleId, gradeId, erpRoleId, rate } = req.body;
        const employee = await prisma.employee.update({
            where: { id: req.params.id },
            data: {
                fullName,
                departmentId,
                roleId,
                gradeId,
                erpRoleId: erpRoleId !== undefined ? (erpRoleId || null) : undefined,
                rate,
            },
            include: { department: true, role: true, grade: true, erpRole: true },
        });
        res.json(employee);
    } catch (error) {
        console.error('Update employee error:', error);
        res.status(500).json({ error: 'Failed to update employee' });
    }
});

// DELETE /api/employees/:id
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.isSuperadmin && !req.user?.canEditEmployeeList) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.employee.delete({ where: { id: req.params.id } });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete employee' });
    }
});

export default router;
