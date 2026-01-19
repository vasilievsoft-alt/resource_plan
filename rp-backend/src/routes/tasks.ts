import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const prisma = new PrismaClient();

// Helper: Check if user can edit WBS for a project
async function canEditWBS(user: AuthRequest['user'], projectId: string): Promise<boolean> {
    if (!user) return false;
    if (user.isSuperadmin) return true;

    const access = await prisma.projectAccess.findUnique({
        where: { userId_projectId: { userId: user.id, projectId } },
    });
    return access?.permissionLevel === 'write_wbs' || access?.permissionLevel === 'write_meta';
}

// GET /api/tasks - Get all tasks (for resource planning)
router.get('/', async (req, res) => {
    try {
        const tasks = await prisma.task.findMany({
            include: {
                roleDetails: { include: { role: true } },
                stage: true,
                epic: true,
                assignments: {
                    include: {
                        employee: { select: { id: true, fullName: true } },
                        role: true,
                    }
                }
            },
            // Maybe filter by date range? For now get all.
            orderBy: [{ startDate: 'asc' }],
        });
        res.json(tasks);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch tasks' });
    }
});

// POST /api/tasks
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const {
            projectId, epicId, stageId, system, result, value, externalLink,
            priority, statusPercent, complexityGlobal, startDate, releaseDate,
            roleDetails, assignments, workVolume, subProject, plannedAcceptanceDate, sdNumber
        } = req.body;

        if (!projectId) {
            return res.status(400).json({ error: 'Bad Request', message: 'projectId is required' });
        }

        if (!await canEditWBS(req.user, projectId)) {
            return res.status(403).json({ error: 'Forbidden: No WBS edit access for this project' });
        }

        const totalHours = roleDetails ? roleDetails.reduce((sum: number, d: any) => sum + (d.hoursEstimate ?? 0), 0) : 0;
        const project = await prisma.project.findUnique({ where: { id: projectId } });
        const estimatedCost = totalHours * (project?.hourRate ?? 0);

        const task = await prisma.task.create({
            data: {
                projectId,
                epicId: epicId || null,
                stageId: stageId || null,
                system,
                result: result || 'New Task',
                value: value || null,
                externalLink: externalLink || null,
                priority: priority ?? 5,
                statusPercent: statusPercent ?? 0,
                complexityGlobal: complexityGlobal ?? 1,
                startDate: startDate ? new Date(startDate) : new Date(),
                releaseDate: releaseDate ? new Date(releaseDate) : new Date(),
                workVolume: workVolume || null,
                subProject: subProject || null,
                plannedAcceptanceDate: plannedAcceptanceDate ? new Date(plannedAcceptanceDate) : null,
                sdNumber: sdNumber || null,
                estimatedCost,
                roleDetails: roleDetails ? {
                    create: roleDetails.map((d: any) => ({
                        roleId: d.roleId,
                        hoursEstimate: d.hoursEstimate ?? 0,
                        complexity: d.complexity ?? 1,
                        description: d.description,
                        milestoneDate: d.milestoneDate ? new Date(d.milestoneDate) : null,
                    })),
                } : undefined,
                assignments: assignments ? {
                    create: assignments.map((a: any) => ({
                        employeeId: a.employeeId,
                        roleId: a.roleId,
                        percentage: a.percentage ?? 100,
                    })),
                } : undefined,
            },
            include: {
                roleDetails: { include: { role: true } },
                assignments: { include: { employee: true, role: true } },
                epic: true,
                stage: true,
            },
        });

        res.status(201).json(task);
    } catch (error) {
        console.error('Create task error:', error);
        res.status(500).json({ error: 'Failed to create task', message: error instanceof Error ? error.message : 'Unknown error' });
    }
});

// PUT /api/tasks/:id
router.put('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const existingTask = await prisma.task.findUnique({ where: { id: req.params.id } });
        if (!existingTask) return res.status(404).json({ error: 'Task not found' });

        if (!await canEditWBS(req.user, existingTask.projectId)) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const {
            epicId, stageId, system, result, value, externalLink,
            priority, statusPercent, complexityGlobal, startDate, releaseDate,
            roleDetails, assignments, workVolume, subProject, plannedAcceptanceDate, sdNumber
        } = req.body;

        console.log(`Task Update ${req.params.id}: Received stageId=${stageId}, epicId=${epicId}`);

        // Update task
        const task = await prisma.task.update({
            where: { id: req.params.id },
            data: {
                epicId: epicId !== undefined ? (epicId ? epicId : null) : undefined,
                stageId: stageId !== undefined ? (stageId ? stageId : null) : undefined,
                system,
                result,
                value,
                externalLink,
                priority,
                statusPercent,
                complexityGlobal,
                startDate: startDate ? new Date(startDate) : undefined,
                releaseDate: releaseDate ? new Date(releaseDate) : undefined,
            },
        });

        // Update role details if provided
        if (roleDetails && Array.isArray(roleDetails)) {
            for (const detail of roleDetails) {
                await prisma.taskRoleEstimate.upsert({
                    where: { taskId_roleId: { taskId: task.id, roleId: detail.roleId } },
                    update: {
                        hoursEstimate: detail.hoursEstimate,
                        complexity: detail.complexity,
                        description: detail.description,
                        milestoneDate: detail.milestoneDate ? new Date(detail.milestoneDate) : null,
                    },
                    create: {
                        taskId: task.id,
                        roleId: detail.roleId,
                        hoursEstimate: detail.hoursEstimate ?? 0,
                        complexity: detail.complexity ?? 1,
                        description: detail.description,
                        milestoneDate: detail.milestoneDate ? new Date(detail.milestoneDate) : null,
                    },
                });
            }
        }

        // recalculate cost
        const updatedTaskWithDetails = await prisma.task.findUnique({
            where: { id: task.id },
            include: { roleDetails: true, project: true }
        });
        if (updatedTaskWithDetails) {
            const totalHours = updatedTaskWithDetails.roleDetails.reduce((sum, d) => sum + d.hoursEstimate, 0);
            const hourRate = updatedTaskWithDetails.project.hourRate;

            await prisma.task.update({
                where: { id: task.id },
                data: {
                    workVolume: workVolume !== undefined ? workVolume : undefined,
                    subProject: subProject !== undefined ? subProject : undefined,
                    plannedAcceptanceDate: plannedAcceptanceDate ? new Date(plannedAcceptanceDate) : undefined,
                    sdNumber: sdNumber !== undefined ? sdNumber : undefined,
                    estimatedCost: totalHours * hourRate
                }
            });
        }

        // Update assignments if provided
        if (assignments && Array.isArray(assignments)) {
            // Delete existing assignments for this task
            await prisma.taskAssignment.deleteMany({ where: { taskId: task.id } });

            // Create new assignments
            for (const assignment of assignments) {
                await prisma.taskAssignment.create({
                    data: {
                        taskId: task.id,
                        employeeId: assignment.employeeId,
                        roleId: assignment.roleId,
                        percentage: assignment.percentage ?? 100,
                    },
                });
            }
        }

        const updatedTask = await prisma.task.findUnique({
            where: { id: req.params.id },
            include: {
                roleDetails: { include: { role: true } },
                assignments: { include: { employee: true, role: true } },
                epic: true,
                stage: true,
            },
        });

        res.json(updatedTask);
    } catch (error) {
        console.error('Update task error:', error);
        res.status(500).json({ error: 'Failed to update task' });
    }
});

// DELETE /api/tasks/:id
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const task = await prisma.task.findUnique({ where: { id: req.params.id } });
        if (!task) return res.status(404).json({ error: 'Task not found' });

        if (!await canEditWBS(req.user, task.projectId)) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.task.delete({ where: { id: req.params.id } });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete task' });
    }
});

export default router;
