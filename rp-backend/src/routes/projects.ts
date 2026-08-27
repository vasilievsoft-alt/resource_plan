import { Router, Response } from 'express';
import prisma from '../db';
import { authMiddleware, AuthRequest, isAdmin, isMP } from '../middleware/auth';
import wbsVersionsRouter from './wbs-versions';
import { logAction, AuditActions } from '../services/audit';

const router = Router();
// Prisma is imported from db.ts

// Nested resource: versions of project WBS
router.use('/:id/wbs-versions', wbsVersionsRouter);

// GET /api/projects
router.get('/', async (req, res) => {
    try {
        const projects = await prisma.project.findMany({
            include: {
                _count: { select: { tasks: true, allocations: true } },
                stages: { orderBy: { startDate: 'asc' } },
                projectRoles: { include: { role: true } },
            },
            orderBy: { name: 'asc' },
        });
        res.json(projects);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch projects' });
    }
});

// GET /api/projects/:id
router.get('/:id', async (req, res) => {
    try {
        const project = await prisma.project.findUnique({
            where: { id: req.params.id },
            include: {
                stages: { orderBy: { startDate: 'asc' } },
                projectRoles: { include: { role: true } },
                tasks: {
                    include: {
                        roleDetails: { include: { role: true } },
                        stage: true,
                        epic: true,
                    },
                    orderBy: { startDate: 'asc' },
                },
            },
        });
        if (!project) return res.status(404).json({ error: 'Project not found' });
        res.json(project);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch project' });
    }
});

// GET /api/projects/:id/wbs - Get WBS tree
router.get('/:id/wbs', async (req, res) => {
    try {
        const tasks = await prisma.task.findMany({
            where: { projectId: req.params.id },
            include: {
                roleDetails: { include: { role: true } },
                stage: true,
                epic: true,
                assignments: {
                    include: {
                        employee: { select: { id: true, fullName: true, erpRole: true } },
                        role: true,
                    }
                }
            },
            orderBy: [{ startDate: 'asc' }],
        });
        res.json(tasks);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch WBS' });
    }
});

// POST /api/projects (Только админ)
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user)) {
            return res.status(403).json({ error: 'Forbidden: Только администратор может создавать проекты' });
        }

        const { name, contractCode, stages, roleIds, hourRate } = req.body;
        if (!name || !contractCode) {
            return res.status(400).json({ error: 'Name and contractCode are required' });
        }

        const project = await prisma.project.create({
            data: {
                name,
                contractCode,
                hourRate: hourRate ?? 0,
                stages: stages ? {
                    create: stages.map((s: any) => ({
                        name: s.name,
                        erpName: s.erpName,
                        startDate: s.startDate ? new Date(s.startDate) : null,
                        endDate: s.endDate ? new Date(s.endDate) : null,
                    })),
                } : undefined,
                projectRoles: roleIds ? {
                    create: roleIds.map((roleId: string) => ({ roleId })),
                } : undefined,
            },
            include: { stages: true, projectRoles: { include: { role: true } } },
        });

        await logAction(req, AuditActions.PROJECT_CREATE, 'project', project.id, { name, contractCode });
        res.status(201).json(project);
    } catch (error) {
        console.error('Create project error:', error);
        res.status(500).json({ error: 'Failed to create project' });
    }
});

// PUT /api/projects/:id (Админ или МП — редактирование данных проекта)
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        // Проверка прав: админ, МП или write_meta доступ к этому проекту
        let hasAccess = isMP(req.user);

        if (!hasAccess) {
            const access = await prisma.projectAccess.findUnique({
                where: { userId_projectId: { userId: req.user!.id, projectId: req.params.id } },
            });
            hasAccess = !!access && access.permissionLevel === 'write_meta';
        }

        if (!hasAccess) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const { name, contractCode, stages, roleIds, hourRate } = req.body;

        const oldProject = await prisma.project.findUnique({ where: { id: req.params.id } });

        // Update basic project info
        const project = await prisma.project.update({
            where: { id: req.params.id },
            data: { name, contractCode, hourRate },
        });

        // If hourRate changed, update all tasks' estimatedCost
        if (hourRate !== undefined && hourRate !== oldProject?.hourRate) {
            const tasks = await prisma.task.findMany({
                where: { projectId: project.id },
                include: { roleDetails: true }
            });

            for (const task of tasks) {
                const totalHours = task.roleDetails.reduce((sum, d) => sum + d.hoursEstimate, 0);
                await prisma.task.update({
                    where: { id: task.id },
                    data: { estimatedCost: totalHours * hourRate }
                });
            }
        }

        // Update stages if provided
        if (stages && Array.isArray(stages)) {
            const currentStages = await prisma.stage.findMany({ where: { projectId: req.params.id } });
            const currentStageIds = currentStages.map(s => s.id);
            const inputStageIds = stages.map((s: any) => s.id).filter(Boolean);

            // 1. Delete stages that are not in the input
            const idsToDelete = currentStageIds.filter(id => !inputStageIds.includes(id));
            if (idsToDelete.length > 0) {
                await prisma.stage.deleteMany({ where: { id: { in: idsToDelete } } });
            }

            // 2. Update existing and create new
            for (const s of stages) {
                if (s.id) {
                    await prisma.stage.update({
                        where: { id: s.id },
                        data: {
                            name: s.name,
                            erpName: s.erpName,
                            startDate: s.startDate ? new Date(s.startDate) : null,
                            endDate: s.endDate ? new Date(s.endDate) : null,
                        }
                    });
                } else {
                    await prisma.stage.create({
                        data: {
                            projectId: req.params.id,
                            name: s.name,
                            erpName: s.erpName,
                            startDate: s.startDate ? new Date(s.startDate) : null,
                            endDate: s.endDate ? new Date(s.endDate) : null,
                        }
                    });
                }
            }
        }

        // Update project roles if provided
        if (roleIds && Array.isArray(roleIds)) {
            // Delete existing project roles
            await prisma.projectRole.deleteMany({ where: { projectId: req.params.id } });
            // Create new project roles
            await prisma.projectRole.createMany({
                data: roleIds.map((roleId: string) => ({
                    projectId: req.params.id,
                    roleId,
                })),
            });
        }

        const updatedProject = await prisma.project.findUnique({
            where: { id: req.params.id },
            include: { stages: true, projectRoles: { include: { role: true } } },
        });

        await logAction(req, AuditActions.PROJECT_UPDATE, 'project', req.params.id, {
            name,
            contractCode,
            hourRate,
            stagesChanged: !!(stages && Array.isArray(stages)),
            rolesChanged: !!(roleIds && Array.isArray(roleIds)),
        });

        res.json(updatedProject);
    } catch (error) {
        console.error('Update project error:', error);
        res.status(500).json({ error: 'Failed to update project' });
    }
});

// DELETE /api/projects/:id (Только админ)
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user)) {
            return res.status(403).json({ error: 'Forbidden: Только администратор может удалять проекты' });
        }

        await prisma.project.delete({ where: { id: req.params.id } });
        await logAction(req, AuditActions.PROJECT_DELETE, 'project', req.params.id);
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete project' });
    }
});

export default router;
