import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// GET /api/erp-roles - Get all ERP roles
router.get('/', async (req, res) => {
    try {
        const erpRoles = await prisma.eRPRole.findMany({
            orderBy: { name: 'asc' },
        });
        res.json(erpRoles);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch ERP roles' });
    }
});

// GET /api/erp-roles/:id
router.get('/:id', async (req, res) => {
    try {
        const erpRole = await prisma.eRPRole.findUnique({
            where: { id: req.params.id },
            include: {
                _count: { select: { employees: true } },
            },
        });
        if (!erpRole) return res.status(404).json({ error: 'ERP Role not found' });
        res.json(erpRole);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch ERP role' });
    }
});

// POST /api/erp-roles (Superadmin only)
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.isSuperadmin) {
            return res.status(403).json({ error: 'Forbidden: Only superadmin can create ERP roles' });
        }

        const { name } = req.body;
        if (!name) {
            return res.status(400).json({ error: 'Name is required' });
        }

        const erpRole = await prisma.eRPRole.create({ data: { name } });
        res.status(201).json(erpRole);
    } catch (error) {
        res.status(500).json({ error: 'Failed to create ERP role' });
    }
});

// PUT /api/erp-roles/:id (Superadmin only)
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.isSuperadmin) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const { name } = req.body;
        const erpRole = await prisma.eRPRole.update({
            where: { id: req.params.id },
            data: { name },
        });
        res.json(erpRole);
    } catch (error) {
        res.status(500).json({ error: 'Failed to update ERP role' });
    }
});

// DELETE /api/erp-roles/:id (Superadmin only)
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user?.isSuperadmin) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.eRPRole.delete({ where: { id: req.params.id } });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete ERP role' });
    }
});

export default router;
