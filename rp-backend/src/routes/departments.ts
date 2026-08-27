import { Router, Response } from 'express';
import prisma from '../db';
import { authMiddleware, AuthRequest, requireAdmin } from '../middleware/auth';
import { logAction, AuditActions } from '../services/audit';

const router = Router();
// Prisma is imported from db.ts

// GET /api/departments
router.get('/', async (req, res) => {
    try {
        const departments = await prisma.department.findMany({
            include: {
                _count: { select: { employees: true } },
            },
            orderBy: { name: 'asc' },
        });
        res.json(departments);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch departments' });
    }
});

// GET /api/departments/:id
router.get('/:id', async (req, res) => {
    try {
        const dept = await prisma.department.findUnique({
            where: { id: req.params.id },
            include: {
                employees: {
                    include: {
                        role: true,
                        grade: true,
                        allocations: { include: { project: { select: { id: true, name: true } } } },
                    },
                },
            },
        });
        if (!dept) return res.status(404).json({ error: 'Department not found' });
        res.json(dept);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch department' });
    }
});

// POST /api/departments (Superadmin only)
router.post('/', authMiddleware, requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
        const { name } = req.body;
        if (!name) return res.status(400).json({ error: 'Name is required' });

        const dept = await prisma.department.create({ data: { name } });
        await logAction(req, AuditActions.DEPARTMENT_CREATE, 'department', dept.id, { name });
        res.status(201).json(dept);
    } catch (error) {
        res.status(500).json({ error: 'Failed to create department' });
    }
});

// PUT /api/departments/:id (Superadmin only)
router.put('/:id', authMiddleware, requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
        const { name } = req.body;
        const dept = await prisma.department.update({
            where: { id: req.params.id },
            data: { name },
        });
        await logAction(req, AuditActions.DEPARTMENT_UPDATE, 'department', dept.id, { name });
        res.json(dept);
    } catch (error) {
        res.status(500).json({ error: 'Failed to update department' });
    }
});

// DELETE /api/departments/:id (Superadmin only)
router.delete('/:id', authMiddleware, requireAdmin, async (req: AuthRequest, res: Response) => {
    try {
        await prisma.department.delete({ where: { id: req.params.id } });
        await logAction(req, AuditActions.DEPARTMENT_DELETE, 'department', req.params.id);
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete department' });
    }
});

export default router;

