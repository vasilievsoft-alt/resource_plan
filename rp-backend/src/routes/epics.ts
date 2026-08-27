import { Router, Response } from 'express';
import prisma from '../db';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { logAction, AuditActions } from '../services/audit';

const router = Router();
// Prisma is imported from db.ts

// Helper: Check if user can edit WBS for a project
// Эпики — часть ВБС: админ, РИП, ГИП или projectAccess write_wbs/write_meta.
async function canEditWBS(user: AuthRequest['user'], projectId?: string): Promise<boolean> {
    if (!user) return false;
    if (['ADMIN', 'RIP', 'GIP'].includes(user.role) || user.isSuperadmin) return true;

    if (!projectId) return false;
    const access = await prisma.projectAccess.findUnique({
        where: { userId_projectId: { userId: user.id, projectId } },
    });
    return access?.permissionLevel === 'write_wbs' || access?.permissionLevel === 'write_meta';
}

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

        if (!await canEditWBS(req.user, projectId)) {
            return res.status(403).json({ error: 'Forbidden: Нет прав на редактирование ВБС' });
        }

        const epic = await prisma.epic.create({
            data: { projectId, name, kaitenId: kaitenId || null },
        });
        await logAction(req, AuditActions.EPIC_CREATE, 'epic', epic.id, { projectId, name });
        res.status(201).json(epic);
    } catch (error) {
        console.error('Create epic error:', error);
        res.status(500).json({ error: 'Failed to create epic' });
    }
});

// PUT /api/epics/:id
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const existing = await prisma.epic.findUnique({ where: { id: req.params.id } });
        if (!existing) return res.status(404).json({ error: 'Epic not found' });

        if (!await canEditWBS(req.user, existing.projectId)) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const { name, kaitenId } = req.body;

        const epic = await prisma.epic.update({
            where: { id: req.params.id },
            data: { name, kaitenId },
        });
        await logAction(req, AuditActions.EPIC_UPDATE, 'epic', epic.id, { projectId: existing.projectId, name });
        res.json(epic);
    } catch (error) {
        console.error('Update epic error:', error);
        res.status(500).json({ error: 'Failed to update epic' });
    }
});

// DELETE /api/epics/:id
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const existing = await prisma.epic.findUnique({ where: { id: req.params.id } });
        if (!existing) return res.status(404).json({ error: 'Epic not found' });

        if (!await canEditWBS(req.user, existing.projectId)) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.epic.delete({ where: { id: req.params.id } });
        await logAction(req, AuditActions.EPIC_DELETE, 'epic', req.params.id, { projectId: existing.projectId, name: existing.name });
        res.status(204).send();
    } catch (error) {
        console.error('Delete epic error:', error);
        res.status(500).json({ error: 'Failed to delete epic' });
    }
});

export default router;
