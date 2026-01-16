import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// ========== EPICS ==========

// GET /api/epics?projectId=X
router.get('/', async (req, res) => {
    try {
        const { projectId } = req.query;
        const where = projectId ? { projectId: projectId as string } : {};

        const epics = await prisma.epic.findMany({
            where,
            include: {
                _count: { select: { tasks: true } },
            },
            orderBy: { name: 'asc' },
        });
        res.json(epics);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch epics' });
    }
});

// POST /api/epics
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const { projectId, name, kaitenId } = req.body;

        if (!projectId || !name) {
            return res.status(400).json({ error: 'projectId and name are required' });
        }

        const epic = await prisma.epic.create({
            data: { projectId, name, kaitenId: kaitenId || null },
        });
        res.status(201).json(epic);
    } catch (error) {
        console.error('Create epic error:', error);
        res.status(500).json({ error: 'Failed to create epic' });
    }
});

// PUT /api/epics/:id
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const { name, kaitenId } = req.body;

        const epic = await prisma.epic.update({
            where: { id: req.params.id },
            data: { name, kaitenId },
        });
        res.json(epic);
    } catch (error) {
        res.status(500).json({ error: 'Failed to update epic' });
    }
});

// DELETE /api/epics/:id
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        await prisma.epic.delete({ where: { id: req.params.id } });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete epic' });
    }
});

export default router;
