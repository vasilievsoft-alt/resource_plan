import { Router } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// GET /api/analytics/capacity-vs-load?departmentId=X&year=2024
router.get('/capacity-vs-load', async (req, res) => {
    try {
        const { departmentId, year } = req.query;

        if (!departmentId || !year) {
            return res.status(400).json({ error: 'departmentId and year are required' });
        }

        const yearNum = parseInt(year as string);

        // 1. Get employees count for Capacity
        const employeeCount = await prisma.employee.count({
            where: { departmentId: departmentId as string },
        });
        const capacityHoursPerMonth = employeeCount * 160; // 160 hours/month FTE

        // 2. Get allocations for Allocated
        const allocations = await prisma.allocation.findMany({
            where: {
                year: yearNum,
                employee: { departmentId: departmentId as string },
            },
        });

        // 3. Get tasks for Required (simplified: sum hours by department type)
        // Map departmentId to departmentType (this is a simplification, in real app you'd have explicit mapping)
        const dept = await prisma.department.findUnique({ where: { id: departmentId as string } });
        let deptType = 'backend'; // default
        if (dept?.name.includes('Аналитики')) deptType = 'analytics';
        else if (dept?.name.includes('Тестирования')) deptType = 'qa';
        else if (dept?.name.includes('Управление')) deptType = 'manager';

        const taskEstimates = await prisma.taskDepartmentEstimate.findMany({
            where: { departmentType: deptType },
            include: {
                task: { select: { startDate: true, releaseDate: true } },
            },
        });

        // Build monthly data
        const monthlyData: Record<number, { capacity: number; allocated: number; required: number }> = {};
        for (let m = 1; m <= 12; m++) {
            monthlyData[m] = { capacity: capacityHoursPerMonth, allocated: 0, required: 0 };
        }

        // Sum allocations per month
        for (const alloc of allocations) {
            if (monthlyData[alloc.month]) {
                monthlyData[alloc.month].allocated += (alloc.loadPercent / 100) * 160;
            }
        }

        // Distribute task hours across months (simplified: evenly across task duration)
        for (const est of taskEstimates) {
            const startMonth = est.task.startDate.getMonth() + 1;
            const endMonth = est.task.releaseDate.getMonth() + 1;
            const duration = Math.max(1, endMonth - startMonth + 1);
            const hoursPerMonth = est.hoursEstimate / duration;

            for (let m = startMonth; m <= endMonth && m <= 12; m++) {
                if (monthlyData[m]) {
                    monthlyData[m].required += hoursPerMonth;
                }
            }
        }

        // Format response
        const result = Object.entries(monthlyData).map(([month, data]) => ({
            month: parseInt(month),
            capacityFTE: parseFloat((data.capacity / 160).toFixed(1)),
            allocatedFTE: parseFloat((data.allocated / 160).toFixed(1)),
            requiredFTE: parseFloat((data.required / 160).toFixed(1)),
        }));

        res.json({ year: yearNum, departmentId, data: result });
    } catch (error) {
        console.error('Analytics error:', error);
        res.status(500).json({ error: 'Failed to compute analytics' });
    }
});

// GET /api/analytics/dictionaries - Get roles and grades
router.get('/dictionaries', async (req, res) => {
    try {
        const [roles, grades] = await Promise.all([
            prisma.role.findMany({ orderBy: { name: 'asc' } }),
            prisma.grade.findMany({ orderBy: { name: 'asc' } }),
        ]);
        res.json({ roles, grades });
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch dictionaries' });
    }
});

export default router;
