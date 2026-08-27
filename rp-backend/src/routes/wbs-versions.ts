import { Router, Response } from 'express';
import prisma from '../db';
import { authMiddleware, AuthRequest, canEditWbsRole } from '../middleware/auth';
import { createWbsVersion, setActualWbsVersion } from '../services/wbsVersion';
import { logAction, AuditActions } from '../services/audit';

const router = Router({ mergeParams: true });

// ВБС-версии могут управлять админ, РИП, ГИП (или write_meta доступ к проекту)
const canManageWbs = async (req: AuthRequest, projectId: string): Promise<boolean> => {
    if (canEditWbsRole(req.user)) return true;
    const access = await prisma.projectAccess.findUnique({
        where: { userId_projectId: { userId: req.user!.id, projectId } },
    });
    return !!access && access.permissionLevel === 'write_meta';
};

// GET /api/projects/:id/wbs-versions
router.get('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const [versions, project] = await Promise.all([
            prisma.wbsVersion.findMany({
                where: { projectId: req.params.id },
                orderBy: { version: 'desc' },
                select: {
                    id: true,
                    version: true,
                    label: true,
                    source: true,
                    createdAt: true,
                },
            }),
            prisma.project.findUnique({
                where: { id: req.params.id },
                select: { actualVersionId: true },
            }),
        ]);
        res.json({ versions, actualVersionId: project?.actualVersionId ?? null });
    } catch (error) {
        console.error('List wbs-versions error:', error);
        res.status(500).json({ error: 'Failed to fetch WBS versions' });
    }
});

// GET /api/projects/:id/wbs-versions/:versionId/data - snapshot content for preview
router.get('/:versionId/data', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const record = await prisma.wbsVersion.findUnique({
            where: { id: req.params.versionId },
            select: { id: true, projectId: true, version: true, label: true, source: true, createdAt: true, data: true },
        });
        if (!record || record.projectId !== req.params.id) {
            return res.status(404).json({ error: 'Version not found' });
        }
        res.json(record);
    } catch (error) {
        console.error('Get wbs-version data error:', error);
        res.status(500).json({ error: 'Failed to fetch WBS version' });
    }
});

// POST /api/projects/:id/wbs-versions  { label?: string } - manual snapshot
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const projectId = req.params.id;
        const project = await prisma.project.findUnique({ where: { id: projectId } });
        if (!project) return res.status(404).json({ error: 'Project not found' });

        if (!(await canManageWbs(req, projectId))) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const version = await createWbsVersion(projectId, 'manual', req.body?.label || null);
        await logAction(req, AuditActions.WBS_VERSION_CREATE, 'wbs_version', version.id, { projectId, label: req.body?.label || null });
        res.status(201).json(version);
    } catch (error: any) {
        console.error('Create wbs-version error:', error);
        res.status(500).json({ error: error.message || 'Failed to create WBS version' });
    }
});

// POST /api/projects/:id/wbs-versions/:versionId/set-actual
// The actual version does not have to be the latest one.
router.post('/:versionId/set-actual', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const projectId = req.params.id;
        const record = await prisma.wbsVersion.findUnique({ where: { id: req.params.versionId } });
        if (!record || record.projectId !== projectId) {
            return res.status(404).json({ error: 'Version not found' });
        }

        if (!(await canManageWbs(req, projectId))) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const result = await setActualWbsVersion(record.id);
        await logAction(req, AuditActions.WBS_VERSION_RESTORE, 'wbs_version', record.id, {
            projectId,
            version: record.version,
            action: 'set-actual',
            appliedTasks: result.appliedTasks,
        });
        res.json({ message: 'WBS version is now actual', ...result });
    } catch (error: any) {
        console.error('Set actual wbs-version error:', error);
        res.status(500).json({ error: error.message || 'Failed to set actual WBS version' });
    }
});

export default router;
