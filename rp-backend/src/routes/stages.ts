import { Router, Response } from 'express';
import prisma from '../db';
import { authMiddleware, AuthRequest, isMP } from '../middleware/auth';
import { logAction, AuditActions } from '../services/audit';

const router = Router();
// Prisma is imported from db.ts

// Helper: Check if user can edit project
// Этапы — часть данных проекта: админ, МП или write_meta доступ.
async function canEditProject(user: AuthRequest['user'], projectId: string): Promise<boolean> {
    if (!user) return false;
    if (isMP(user)) return true;

    const access = await prisma.projectAccess.findUnique({
        where: { userId_projectId: { userId: user.id, projectId } },
    });
    return !!access && access.permissionLevel === 'write_meta';
}

// GET /api/stages?projectId=xxx
router.get('/', async (req, res) => {
    try {
        const { projectId } = req.query;
        const where = projectId ? { projectId: projectId as string } : {};

        const stages = await prisma.stage.findMany({
            where,
            include: { project: { select: { id: true, name: true } } },
            orderBy: { startDate: 'asc' },
        });
        res.json(stages);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch stages' });
    }
});

// GET /api/stages/:id
router.get('/:id', async (req, res) => {
    try {
        const stage = await prisma.stage.findUnique({
            where: { id: req.params.id },
            include: {
                project: { select: { id: true, name: true } },
                _count: { select: { tasks: true } },
            },
        });
        if (!stage) return res.status(404).json({ error: 'Stage not found' });
        res.json(stage);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch stage' });
    }
});

// POST /api/stages
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const { projectId, name, erpName, startDate, endDate } = req.body;

        if (!projectId || !name) {
            return res.status(400).json({ error: 'projectId and name are required' });
        }

        if (!await canEditProject(req.user, projectId)) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const stage = await prisma.stage.create({
            data: {
                projectId,
                name,
                erpName: erpName || null,
                startDate: startDate ? new Date(startDate) : null,
                endDate: endDate ? new Date(endDate) : null,
            },
        });
        await logAction(req, AuditActions.STAGE_CREATE, 'stage', stage.id, { projectId, name });
        res.status(201).json(stage);
    } catch (error) {
        res.status(500).json({ error: 'Failed to create stage' });
    }
});

// PUT /api/stages/:id
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const existing = await prisma.stage.findUnique({ where: { id: req.params.id } });
        if (!existing) return res.status(404).json({ error: 'Stage not found' });

        if (!await canEditProject(req.user, existing.projectId)) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const { name, erpName, startDate, endDate } = req.body;
        const stage = await prisma.stage.update({
            where: { id: req.params.id },
            data: {
                name,
                erpName,
                startDate: startDate ? new Date(startDate) : undefined,
                endDate: endDate ? new Date(endDate) : undefined,
            },
        });
        await logAction(req, AuditActions.STAGE_UPDATE, 'stage', stage.id, { projectId: existing.projectId, name });
        res.json(stage);
    } catch (error) {
        res.status(500).json({ error: 'Failed to update stage' });
    }
});

// DELETE /api/stages/:id
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const existing = await prisma.stage.findUnique({ where: { id: req.params.id } });
        if (!existing) return res.status(404).json({ error: 'Stage not found' });

        if (!await canEditProject(req.user, existing.projectId)) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.stage.delete({ where: { id: req.params.id } });
        await logAction(req, AuditActions.STAGE_DELETE, 'stage', req.params.id, { projectId: existing.projectId, name: existing.name });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete stage' });
    }
});

export default router;
