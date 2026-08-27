import prisma from '../db';
import { AuthRequest } from '../middleware/auth';

// ===== Действия для журнала аудита =====
export const AuditActions = {
    LOGIN_SUCCESS: 'AUTH_LOGIN',
    LOGIN_FAILED: 'AUTH_LOGIN_FAILED',
    PROJECT_CREATE: 'PROJECT_CREATE',
    PROJECT_UPDATE: 'PROJECT_UPDATE',
    PROJECT_DELETE: 'PROJECT_DELETE',
    STAGE_CREATE: 'STAGE_CREATE',
    STAGE_UPDATE: 'STAGE_UPDATE',
    STAGE_DELETE: 'STAGE_DELETE',
    DEPARTMENT_CREATE: 'DEPARTMENT_CREATE',
    DEPARTMENT_UPDATE: 'DEPARTMENT_UPDATE',
    DEPARTMENT_DELETE: 'DEPARTMENT_DELETE',
    EPIC_CREATE: 'EPIC_CREATE',
    EPIC_UPDATE: 'EPIC_UPDATE',
    EPIC_DELETE: 'EPIC_DELETE',
    TASK_CREATE: 'TASK_CREATE',
    TASK_UPDATE: 'TASK_UPDATE',
    TASK_DELETE: 'TASK_DELETE',
    ALLOCATION_UPSERT: 'ALLOCATION_UPSERT',
    ALLOCATION_DELETE: 'ALLOCATION_DELETE',
    EMPLOYEE_CREATE: 'EMPLOYEE_CREATE',
    EMPLOYEE_UPDATE: 'EMPLOYEE_UPDATE',
    EMPLOYEE_DELETE: 'EMPLOYEE_DELETE',
    IMPORT_STAFF: 'IMPORT_STAFF',
    IMPORT_WBS: 'IMPORT_WBS',
    WBS_VERSION_CREATE: 'WBS_VERSION_CREATE',
    WBS_VERSION_RESTORE: 'WBS_VERSION_RESTORE',
    USER_CREATE: 'USER_CREATE',
    USER_UPDATE: 'USER_UPDATE',
    USER_DELETE: 'USER_DELETE',
} as const;

/**
 * Записывает действие пользователя в журнал аудита.
 * Не бросает исключений — сбой логирования не должен ломать основной сценарий.
 */
export const logAction = async (
    req: AuthRequest,
    action: string,
    entityType?: string,
    entityId?: string | null,
    details?: any
): Promise<void> => {
    try {
        await prisma.auditLog.create({
            data: {
                userId: req.user?.id,
                userLogin: req.user?.login,
                action,
                entityType,
                entityId: entityId ? String(entityId) : undefined,
                details: details === undefined ? undefined : (details as any),
                ip: req.ip || (Array.isArray(req.ips) ? req.ips[0] : undefined),
            },
        });
    } catch (error: any) {
        console.error('Audit log error:', error?.message);
    }
};
