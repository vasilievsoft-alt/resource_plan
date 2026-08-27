import { Router, Response } from 'express';
import prisma from '../db';
import { authMiddleware, AuthRequest, isAdmin, isRIP } from '../middleware/auth';
import { logAction, AuditActions } from '../services/audit';

const router = Router();
// Prisma is imported from db.ts

// Helper: Check if user can manage allocations for a department
// РИП может редактировать загрузку любых сотрудников, админ — тоже всё,
// иначе нужен departmentAccess с уровнем manage_allocations.
async function canManageAllocations(user: AuthRequest['user'], departmentId: string): Promise<boolean> {
    if (!user) return false;
    if (isAdmin(user) || isRIP(user)) return true;

    const access = await prisma.departmentAccess.findUnique({
        where: { userId_departmentId: { userId: user.id, departmentId } },
    });
    return access?.permissionLevel === 'manage_allocations';
}

// GET /api/allocations?departmentId=X&year=2024
router.get('/', async (req, res) => {
    try {
        const { departmentId, year, month, employeeId } = req.query;

        const where: any = {};
        if (year) where.year = parseInt(year as string);
        if (month) where.month = parseInt(month as string);
        if (employeeId) where.employeeId = employeeId;

        // If departmentId, filter by employees in that department
        let allocations;
        if (departmentId) {
            allocations = await prisma.allocation.findMany({
                where: {
                    ...where,
                    employee: { departmentId: departmentId as string },
                },
                include: {
                    employee: { select: { id: true, fullName: true } },
                    project: { select: { id: true, name: true } },
                },
                orderBy: [{ year: 'asc' }, { month: 'asc' }],
            });
        } else {
            allocations = await prisma.allocation.findMany({
                where,
                include: {
                    employee: { select: { id: true, fullName: true } },
                    project: { select: { id: true, name: true } },
                },
                orderBy: [{ year: 'asc' }, { month: 'asc' }],
            });
        }

        res.json(allocations);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch allocations' });
    }
});

// POST /api/allocations (Upsert)
router.post('/', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const { employeeId, projectId, year, month, hours } = req.body;

        console.log('POST /api/allocations - Request body:', { employeeId, projectId, year, month, hours });
        console.log('User:', req.user);

        if (!employeeId || !projectId || !year || !month || hours === undefined) {
            return res.status(400).json({ error: 'All fields are required' });
        }

        // Check permission by department
        const employee = await prisma.employee.findUnique({ where: { id: employeeId } });
        if (!employee) return res.status(404).json({ error: 'Employee not found' });

        console.log('Employee departmentId:', employee.departmentId);

        const canManage = await canManageAllocations(req.user, employee.departmentId);
        console.log('Can manage allocations:', canManage);

        if (!canManage) {
            return res.status(403).json({ error: 'Forbidden: No allocation management access for this department' });
        }

        // Upsert allocation
        const allocation = await prisma.allocation.upsert({
            where: {
                employeeId_projectId_year_month: { employeeId, projectId, year, month },
            },
            update: { hours },
            create: { employeeId, projectId, year, month, hours },
            include: {
                employee: { select: { id: true, fullName: true } },
                project: { select: { id: true, name: true } },
            },
        });

        await logAction(req, AuditActions.ALLOCATION_UPSERT, 'allocation', allocation.id, {
            employeeId,
            employeeName: employee.fullName,
            projectId,
            year,
            month,
            hours,
        });

        res.json(allocation);
    } catch (error) {
        console.error('Allocation error:', error);
        if (error instanceof Error) {
            console.error('Error message:', error.message);
            console.error('Error stack:', error.stack);
        }
        res.status(500).json({ error: 'Failed to set allocation', message: error instanceof Error ? error.message : 'Unknown error' });
    }
});

// DELETE /api/allocations/:id
router.delete('/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        const allocation = await prisma.allocation.findUnique({
            where: { id: req.params.id },
            include: { employee: true },
        });

        if (!allocation) return res.status(404).json({ error: 'Allocation not found' });

        if (!await canManageAllocations(req.user, allocation.employee.departmentId)) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.allocation.delete({ where: { id: req.params.id } });
        await logAction(req, AuditActions.ALLOCATION_DELETE, 'allocation', req.params.id, {
            employeeId: allocation.employeeId,
            projectId: allocation.projectId,
            year: allocation.year,
            month: allocation.month,
            hours: allocation.hours,
        });
        res.status(204).send();
    } catch (error) {
        res.status(500).json({ error: 'Failed to delete allocation' });
    }
});

export default router;
