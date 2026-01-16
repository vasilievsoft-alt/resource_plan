import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// GET /api/roles - Get all technical roles
router.get('/', async (req, res) => {
    try {
        const roles = await prisma.role.findMany({
            orderBy: { name: 'asc' },
        });
        res.json(roles);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch roles' });
    }
});

// GET /api/roles/:id
router.get('/:id', async (req, res) => {
    try {
        const role = await prisma.role.findUnique({
            where: { id: req.params.id },
            include: {
                _count: { select: { employees: true, projectRoles: true, taskEstimates: true } },
            },
        });
        if (!role) return res.status(404).json({ error: 'Role not found' });
        res.json(role);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch role' });
    }
});

// POST /api/roles (Superadmin only)
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.isSuperadmin) {
            return res.status(403).json({ error: 'Forbidden: Only superadmin can create roles' });
        }

        const { name } = req.body;
        if (!name) {
            return res.status(400).json({ error: 'Name is required' });
        }

        const role = await prisma.role.create({ data: { name } });
        res.status(201).json(role);
    } catch (error) {
        res.status(500).json({ error: 'Failed to create role' });
    }
});

// PUT /api/roles/:id (Superadmin only)
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.isSuperadmin) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const { name } = req.body;
        const role = await prisma.role.update({
            where: { id: req.params.id },
            data: { name },
        });
        res.json(role);
    } catch (error) {
        res.status(500).json({ error: 'Failed to update role' });
    }
});

// DELETE /api/roles/:id (Superadmin only)
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.isSuperadmin) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.role.delete({ where: { id: req.params.id } });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete role' });
    }
});

export default router;
