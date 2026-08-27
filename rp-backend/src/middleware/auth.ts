import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export type SystemRole = 'ADMIN' | 'MP' | 'RIP' | 'GIP' | 'USER';

export interface AuthRequest extends Request {
    user?: {
        id: string;
        login: string;
        role: SystemRole;
        isSuperadmin: boolean;
        canEditProjectList: boolean;
        canEditEmployeeList: boolean;
    };
}

export const authMiddleware = (req: AuthRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Unauthorized: No token provided' });
    }

    const token = authHeader.split(' ')[1];

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secret') as AuthRequest['user'];
        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({ error: 'Unauthorized: Invalid token' });
    }
};

// ===== Проверки системных ролей =====

// Администратор — может всё
export const isAdmin = (user?: AuthRequest['user']): boolean =>
    !!user && (user.isSuperadmin || user.role === 'ADMIN');

// МП — редактирование данных проекта
export const isMP = (user?: AuthRequest['user']): boolean =>
    !!user && (user.role === 'MP' || isAdmin(user) || !!user.canEditProjectList);

// РИП — редактирование загрузки сотрудников и ВБС
export const isRIP = (user?: AuthRequest['user']): boolean => !!user && user.role === 'RIP';

// ГИП — редактирование только ВБС
export const isGIP = (user?: AuthRequest['user']): boolean => !!user && user.role === 'GIP';

// Редактирование ВБС: админ, РИП, ГИП (+ пер-project доступ)
export const canEditWbsRole = (user?: AuthRequest['user']): boolean =>
    isAdmin(user) || isRIP(user) || isGIP(user);

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user?.isSuperadmin) {
        return res.status(403).json({ error: 'Forbidden: Superadmin access required' });
    }
    next();
};

export const requireRole = (...roles: SystemRole[]) => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        if (!req.user) {
            return res.status(401).json({ error: 'Unauthorized' });
        }
        if (!isAdmin(req.user) && !roles.includes(req.user.role)) {
            return res.status(403).json({ error: 'Forbidden: Insufficient permissions' });
        }
        next();
    };
};
