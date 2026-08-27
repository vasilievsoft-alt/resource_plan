import { Router, Response } from 'express';
import prisma from '../db';
import { authMiddleware, AuthRequest } from '../middleware/auth';
import { logAction } from '../services/audit';
import {
    isKaitenConfigured,
    getKaitenWebUrl,
    listKaitenUsers,
    syncTimeLogs,
    getSpentSummary,
} from '../services/kaiten';

const router = Router();

// GET /api/kaiten/settings — конфигурация для фронтенда
router.get('/settings', async (_req, res) => {
    res.json({ enabled: isKaitenConfigured(), baseUrl: getKaitenWebUrl() });
});

// GET /api/kaiten/users — список пользователей Kaiten (для маппинга сотрудников)
router.get('/users', authMiddleware, async (_req: AuthRequest, res: Response) => {
    if (!isKaitenConfigured()) return res.json([]);
    try {
        const users = await listKaitenUsers();
        res.json(users.map(u => ({ id: u.id, fullName: u.full_name || u.username || String(u.id), email: u.email ?? null })));
    } catch (error) {
        console.error('Kaiten users error:', error);
        res.status(502).json({ error: 'Не удалось получить пользователей Kaiten', message: error instanceof Error ? error.message : 'Unknown' });
    }
});

// POST /api/kaiten/sync — синхронизация таймлогов
// body: { taskId?, projectId? }
router.post('/sync', authMiddleware, async (req: AuthRequest, res: Response) => {
    if (!isKaitenConfigured()) {
        return res.status(400).json({ error: 'Kaiten не настроен на сервере (KAITEN_URL, KAITEN_API_TOKEN)' });
    }
    try {
        const { taskId, projectId } = req.body || {};
        const result = await syncTimeLogs({ taskId, projectId });
        await logAction(req, 'KAITEN_SYNC', projectId ? 'project' : taskId ? 'task' : undefined, projectId || taskId || null, result);
        res.json(result);
    } catch (error) {
        console.error('Kaiten sync error:', error);
        res.status(502).json({ error: 'Ошибка синхронизации с Kaiten', message: error instanceof Error ? error.message : 'Unknown' });
    }
});

// GET /api/kaiten/spent-summary?departmentId=...&from=YYYY-MM&to=YYYY-MM
// Фактические часы по сотрудникам за период (по месяцам, проектам и задачам)
router.get('/spent-summary', async (req, res) => {
    try {
        const { departmentId, employeeIds, from, to } = req.query;
        if (!from || !to) {
            return res.status(400).json({ error: 'from и to обязательны (формат YYYY-MM)' });
        }

        const parseMonth = (value: string, endOfDay = false) => {
            const [y, m] = value.split('-').map(Number);
            if (!y || !m || m < 1 || m > 12) throw new Error(`Некорректный месяц: ${value}`);
            return new Date(Date.UTC(y, endOfDay ? m : m - 1, endOfDay ? 0 : 1));
        };

        const from_ = parseMonth(String(from));
        const to_ = parseMonth(String(to), true);

        const ids = typeof employeeIds === 'string' && employeeIds.length > 0 ? employeeIds.split(',') : undefined;

        const summary = await getSpentSummary({
            departmentId: departmentId as string | undefined,
            employeeIds: ids,
            from: from_,
            to: to_,
        });

        const lastSync = await prisma.task.aggregate({ _max: { kaitenSyncedAt: true } });
        res.json({
            ...summary,
            enabled: isKaitenConfigured(),
            lastSyncedAt: lastSync._max.kaitenSyncedAt,
        });
    } catch (error) {
        console.error('Spent summary error:', error);
        res.status(500).json({ error: 'Ошибка выборки фактических часов', message: error instanceof Error ? error.message : 'Unknown' });
    }
});

export default router;
