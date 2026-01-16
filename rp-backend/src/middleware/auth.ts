import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface AuthRequest extends Request {
    user?: {
        id: string;
        login: string;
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

export const requireSuperadmin = (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user?.isSuperadmin) {
        return res.status(403).json({ error: 'Forbidden: Superadmin access required' });
    }
    next();
};
