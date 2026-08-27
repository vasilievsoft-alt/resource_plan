import prisma from '../db';

// ===== Конфигурация Kaiten (env) =====
// KAITEN_URL — адрес инстанса, напр. https://company.kaiten.ru
// KAITEN_API_TOKEN — персональный API-токен (Профиль → API Key в Kaiten)
const KAITEN_URL = (process.env.KAITEN_URL || '').replace(/\/+$/, '');
const KAITEN_API_TOKEN = process.env.KAITEN_API_TOKEN || '';
const API_PREFIX = '/api/latest';
const MAX_DEPTH = 5; // глубина обхода дочерних карточек

export function isKaitenConfigured(): boolean {
    return Boolean(KAITEN_URL && KAITEN_API_TOKEN);
}

export function getKaitenBaseUrl(): string {
    return `${KAITEN_URL}${API_PREFIX}`;
}

/** URL веб-интерфейса Kaiten (для формирования ссылок на карточки) */
export function getKaitenWebUrl(): string | null {
    return isKaitenConfigured() ? KAITEN_URL : null;
}

export function buildCardUrl(cardId: number, spaceId?: number | null): string {
    if (spaceId != null) return `${KAITEN_URL}/space/${spaceId}/card/${cardId}`;
    return `${KAITEN_URL}`;
}

/**
 * Разбирает ввод пользователя: полная ссылка на карточку
 * (https://company.kaiten.ru/space/1/card/12345) или просто число.
 * Возвращает ID и исходную ссылку (если это была ссылка).
 */
export function parseKaitenCardInput(input: string): { cardId: number; url: string | null } | null {
    if (!input) return null;
    const value = String(input).trim();
    if (/^\d+$/.test(value)) return { cardId: parseInt(value, 10), url: null };
    const match = value.match(/^(https?:\/\/[^\s]*\/card\/(\d+))/i);
    if (match) {
        // Нормализуем ссылку до .../space/<spaceId>/card/<cardId>, если space есть в URL
        const spaceMatch = value.match(/\/space\/(\d+)\/card\/(\d+)/i);
        if (spaceMatch) {
            return { cardId: parseInt(spaceMatch[2], 10), url: `${KAITEN_URL}/space/${spaceMatch[1]}/card/${spaceMatch[2]}` };
        }
        return { cardId: parseInt(match[2], 10), url: null };
    }
    return null;
}

/** Совместимость: только ID */
export function parseKaitenCardId(input: string): number | null {
    return parseKaitenCardInput(input)?.cardId ?? null;
}

// ===== HTTP клиент =====

export class KaitenApiError extends Error {
    constructor(public readonly status: number, message: string) {
        super(message);
        this.name = 'KaitenApiError';
    }
}

async function kaitenGet<T>(path: string): Promise<T> {
    if (!isKaitenConfigured()) {
        throw new KaitenApiError(0, 'Kaiten не настроен: задайте KAITEN_URL и KAITEN_API_TOKEN');
    }

    let lastError: Error | undefined;
    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const resp = await fetch(`${getKaitenBaseUrl()}${path}`, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${KAITEN_API_TOKEN}`,
                    'Content-Type': 'application/json',
                },
                signal: AbortSignal.timeout(15000),
            });

            if (resp.ok) {
                return await resp.json() as T;
            }

            const text = await resp.text();
            // 429 / 5xx — повтор
            if (resp.status === 429 || resp.status >= 500) {
                lastError = new KaitenApiError(resp.status, `Kaiten API ${resp.status}: ${text.slice(0, 300)}`);
                await new Promise(r => setTimeout(r, 1000 * Math.pow(2, attempt)));
                continue;
            }
            throw new KaitenApiError(resp.status, `Kaiten API ${resp.status}: ${text.slice(0, 300)}`);
        } catch (error) {
            if (error instanceof KaitenApiError && error.status < 500 && error.status !== 429) throw error;
            lastError = error as Error;
            if (attempt === 2) break;
            await new Promise(r => setTimeout(r, 1000));
        }
    }
    throw lastError ?? new KaitenApiError(0, 'Неизвестная ошибка запроса к Kaiten');
}

// ===== Типы Kaiten API =====

interface KaitenUser {
    id: number;
    full_name?: string;
    email?: string;
    username?: string;
}

interface KaitenCard {
    id: number;
    title?: string;
    space_id?: number;
    board_id?: number;
    column_id?: number;
    children?: { id: number }[];
}

export interface KaitenTimeLog {
    id: number;
    card_id: number;
    time_spent: number;   // минуты
    comment?: string | null;
    for_date?: string | null;  // дата, за которую залогировано время
    created?: string | null;
    author?: { id: number; full_name?: string } | null;
    user_id?: number | null;
}

// ===== Публичные методы =====

export async function listKaitenUsers(): Promise<KaitenUser[]> {
    return kaitenGet<KaitenUser[]>('/users');
}

export async function getCard(cardId: number): Promise<KaitenCard> {
    return kaitenGet<KaitenCard>(`/cards/${cardId}`);
}

async function listChildren(cardId: number): Promise<KaitenCard[]> {
    return kaitenGet<KaitenCard[]>(`/cards/${cardId}/children`);
}

/** Собирает IDs всех карточек поддерева: корневая + дочерние (рекурсивно, с ограничением глубины) */
async function collectCardIds(rootCardId: number): Promise<{ ids: number[]; errors: string[] }> {
    const ids = new Set<number>([rootCardId]);
    const errors: string[] = [];
    let frontier = [rootCardId];

    for (let depth = 0; depth < MAX_DEPTH && frontier.length > 0; depth++) {
        const next: number[] = [];
        for (const parentId of frontier) {
            try {
                const children = await listChildren(parentId);
                for (const child of children) {
                    if (!ids.has(child.id)) {
                        ids.add(child.id);
                        next.push(child.id);
                    }
                }
            } catch (error) {
                errors.push(`Карточка ${parentId}: не удалось получить дочерние (${(error as Error).message})`);
            }
        }
        frontier = next;
    }

    return { ids: [...ids], errors };
}

async function fetchCardTimeLogs(cardId: number): Promise<KaitenTimeLog[]> {
    const logs = await kaitenGet<KaitenTimeLog[]>(`/cards/${cardId}/time-logs`);
    return Array.isArray(logs) ? logs : [];
}

function parseLogDate(log: KaitenTimeLog): Date {
    const raw = log.for_date || log.created;
    if (raw) {
        const d = new Date(raw);
        if (!isNaN(d.getTime())) {
            // Нормализуем к началу дня по UTC, чтобы группировка по месяцам была стабильной
            return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
        }
    }
    return new Date();
}

interface MappingContext {
    byUserId: Map<number, string>;       // kaiten user id -> employee id
    byName: Map<string, string>;         // lower(full_name) -> employee id (только без явного маппинга)
}

async function buildMappingContext(): Promise<MappingContext> {
    const employees = await prisma.employee.findMany({
        select: { id: true, fullName: true, kaitenUserId: true },
    });
    const ctx: MappingContext = { byUserId: new Map(), byName: new Map() };
    for (const emp of employees) {
        if (emp.kaitenUserId != null) {
            ctx.byUserId.set(emp.kaitenUserId, emp.id);
        } else {
            const key = emp.fullName.trim().toLowerCase();
            if (!ctx.byName.has(key)) ctx.byName.set(key, emp.id);
        }
    }
    return ctx;
}

function resolveEmployee(log: KaitenTimeLog, ctx: MappingContext): string | undefined {
    const authorId = log.author?.id ?? log.user_id ?? null;
    if (authorId != null) {
        const direct = ctx.byUserId.get(authorId);
        if (direct) return direct;

        const name = log.author?.full_name?.trim().toLowerCase();
        if (name && ctx.byName.has(name)) return ctx.byName.get(name);
        return undefined;
    }
    return undefined;
}

export interface SyncOptions {
    taskId?: string;     // синхронизировать одну задачу
    projectId?: string;  // все связанные задачи проекта
}

export interface SyncResult {
    tasksTotal: number;
    cardsProcessed: number;
    logsSaved: number;
    unmatchedLogs: number;
    learnedMappings: number; // маппинг угадан по ФИО и сохранён
    errors: string[];
}

/**
 * Синхронизирует таймлоги Kaiten для задач, у которых указана ссылка на историю (kaiten_card_id).
 * Обходит дерево дочерних карточек и сохраняет все time-logs (включая логи из дочерних карт).
 */
export async function syncTimeLogs(options: SyncOptions = {}): Promise<SyncResult> {
    if (!isKaitenConfigured()) {
        throw new KaitenApiError(0, 'Kaiten не настроен: задайте KAITEN_URL и KAITEN_API_TOKEN');
    }

    const where = {
        ...(options.taskId ? { id: options.taskId } : {}),
        ...(options.projectId ? { projectId: options.projectId } : {}),
        kaitenCardId: { not: null },
    };

    const tasks = await prisma.task.findMany({
        where,
        select: { id: true, kaitenCardId: true },
    });

    const result: SyncResult = {
        tasksTotal: tasks.length,
        cardsProcessed: 0,
        logsSaved: 0,
        unmatchedLogs: 0,
        learnedMappings: 0,
        errors: [],
    };

    if (tasks.length === 0) return result;

    const ctx = await buildMappingContext();

    for (const task of tasks) {
        const rootCardId = task.kaitenCardId!;
        try {
            // Определяем точный URL корневой карточки (нужен space_id)
            try {
                const rootCard = await getCard(rootCardId);
                const url = buildCardUrl(rootCard.id, rootCard.space_id);
                await prisma.task.update({ where: { id: task.id }, data: { kaitenUrl: url } });
            } catch (error) {
                result.errors.push(`Карточка ${rootCardId}: не удалось получить данные (${(error as Error).message})`);
            }

            const { ids, errors } = await collectCardIds(rootCardId);
            result.errors.push(...errors);

            const processedCards = new Set<number>();
            const rows: {
                taskId: string; cardId: number; logId: number; employeeId: string | null;
                minutes: number; loggedDate: Date;
            }[] = [];

            for (const cardId of ids) {
                try {
                    const logs = await fetchCardTimeLogs(cardId);
                    processedCards.add(cardId);

                    for (const log of logs) {
                        const employeeId = resolveEmployee(log, ctx);
                        if (!employeeId) result.unmatchedLogs++;
                        rows.push({
                            taskId: task.id,
                            cardId,
                            logId: log.id,
                            employeeId: employeeId ?? null,
                            minutes: Math.round(log.time_spent ?? 0),
                            loggedDate: parseLogDate(log),
                        });
                    }
                } catch (error) {
                    result.errors.push(`Карточка ${cardId}: ${(error as Error).message}`);
                }
            }

            result.cardsProcessed += processedCards.size;

            // Полная замена таймлогов для обработанных карточек этой задачи
            await prisma.$transaction([
                prisma.taskTimeLog.deleteMany({
                    where: { taskId: task.id, cardId: { in: [...processedCards] } },
                }),
                prisma.taskTimeLog.createMany({
                    data: rows.map(r => ({
                        taskId: r.taskId,
                        cardId: r.cardId,
                        logId: r.logId,
                        employeeId: r.employeeId,
                        minutes: r.minutes,
                        loggedDate: r.loggedDate,
                    })),
                    skipDuplicates: true,
                }),
            ]);
            result.logsSaved += rows.length;

            await prisma.task.update({
                where: { id: task.id },
                data: { kaitenSyncedAt: new Date() },
            });
        } catch (error) {
            result.errors.push(`Задача ${task.id} (карточка ${rootCardId}): ${(error as Error).message}`);
        }
    }

    return result;
}

export interface SpentSummaryEmployee {
    total: Record<string, number>;   // "YYYY-MM" -> часы
    projects: Record<string, {
        months: Record<string, number>;
        tasks: { taskId: string; title: string; total: number; months: Record<string, number> }[];
    }>;
}

/**
 * Фактические часы из Kaiten по сотрудникам отдела за период.
 * from/to — границы месяца включительно ("2026-01").
 */
export async function getSpentSummary(params: {
    departmentId?: string;
    employeeIds?: string[];
    from: Date;
    to: Date;
}): Promise<{ employees: Record<string, SpentSummaryEmployee>; generatedAt: string }> {
    const to = new Date(params.to);
    to.setUTCHours(23, 59, 59, 999);

    const logs = await prisma.taskTimeLog.findMany({
        where: {
            loggedDate: { gte: params.from, lte: to },
            employeeId: { not: null },
            ...(params.departmentId ? { employee: { departmentId: params.departmentId } } : {}),
            ...(params.employeeIds ? { employeeId: { in: params.employeeIds } } : {}),
        },
        select: {
            minutes: true,
            loggedDate: true,
            employeeId: true,
            taskId: true,
            task: { select: { id: true, result: true, projectId: true } },
        },
    });

    const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;

    const employees: Record<string, SpentSummaryEmployee> = {};
    for (const log of logs) {
        const empId = log.employeeId!;
        const projId = log.task.projectId;
        const key = monthKey(new Date(log.loggedDate));

        const emp = employees[empId] ??= { total: {}, projects: {} };
        const proj = emp.projects[projId] ??= { months: {}, tasks: [] };

        emp.total[key] = (emp.total[key] || 0) + log.minutes;
        proj.months[key] = (proj.months[key] || 0) + log.minutes;

        let t = proj.tasks.find(x => x.taskId === log.taskId);
        if (!t) {
            t = { taskId: log.taskId, title: log.task.result, total: 0, months: {} };
            proj.tasks.push(t);
        }
        t.total += log.minutes;
        t.months[key] = (t.months[key] || 0) + log.minutes;
    }

    // Минуты -> часы с округлением до 0.25
    const roundHours = (minutes: number) => Math.round((minutes / 60) * 4) / 4;
    for (const emp of Object.values(employees)) {
        for (const k of Object.keys(emp.total)) emp.total[k] = roundHours(emp.total[k]);
        for (const proj of Object.values(emp.projects)) {
            for (const k of Object.keys(proj.months)) proj.months[k] = roundHours(proj.months[k]);
            for (const t of proj.tasks) {
                t.total = roundHours(t.total);
                for (const k of Object.keys(t.months)) t.months[k] = roundHours(t.months[k]);
            }
            proj.tasks.sort((a, b) => b.total - a.total);
        }
    }

    return { employees, generatedAt: new Date().toISOString() };
}
