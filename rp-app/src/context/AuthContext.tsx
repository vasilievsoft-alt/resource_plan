import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authApi, SystemRole } from '../api/client';

export interface User {
    id: string;
    login: string;
    role?: SystemRole;
    isSuperadmin: boolean;
    canEditProjectList: boolean;
    canEditEmployeeList: boolean;
    projectAccess?: any[];
    departmentAccess?: any[];
}

// Ролевая модель:
//  ADMIN — администратор, может всё
//  MP    — менеджер проекта (МП): редактирование данных проекта
//  RIP   — РИП: редактирование загрузки сотрудников и ВБС
//  GIP   — ГИП: редактирование только ВБС
//  USER  — только просмотр
export const ROLE_LABELS: Record<string, string> = {
    ADMIN: 'Администратор',
    MP: 'МП',
    RIP: 'РИП',
    GIP: 'ГИП',
    USER: 'Наблюдатель',
};

interface AuthContextType {
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    isAdmin: boolean;
    roleLabel: string;
    // МП: редактирование данных проекта
    canEditProjectData: boolean;
    // РИП: редактирование загрузки сотрудников
    canEditAllocations: boolean;
    // РИП + ГИП: редактирование ВБС
    canEditWbs: boolean;
    login: (loginStr: string, password: string) => Promise<boolean>;
    logout: () => void;
    hasProjectAccess: (projectId: string, level?: string) => boolean;
    hasDepartmentAccess: (departmentId: string, level?: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const computePermissions = (user: User | null) => {
    const isAdminUser = !!user && (user.isSuperadmin || user.role === 'ADMIN');
    const role = user?.role ?? 'USER';
    return {
        isAdmin: isAdminUser,
        // МП (или админ). Устаревший флаг canEditProjectList тоже даёт доступ для совместимости
        canEditProjectData: isAdminUser || role === 'MP' || !!user?.canEditProjectList,
        // РИП (или админ)
        canEditAllocations: isAdminUser || role === 'RIP',
        // РИП + ГИП (или админ)
        canEditWbs: isAdminUser || role === 'RIP' || role === 'GIP',
    };
};

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [user, setUser] = useState<User | null>(null);
    const [token, setToken] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Check stored token on mount
    useEffect(() => {
        const storedToken = localStorage.getItem('auth_token');
        const storedUser = localStorage.getItem('user');

        if (storedToken && storedUser) {
            setToken(storedToken);
            setUser(JSON.parse(storedUser));

            // Verify token is still valid
            authApi.getMe()
                .then((userData) => {
                    setUser(userData);
                    localStorage.setItem('user', JSON.stringify(userData));
                })
                .catch(() => {
                    // Token invalid, clear
                    localStorage.removeItem('auth_token');
                    localStorage.removeItem('user');
                    setToken(null);
                    setUser(null);
                })
                .finally(() => setIsLoading(false));
        } else {
            setIsLoading(false);
        }
    }, []);

    const login = async (loginStr: string, password: string): Promise<boolean> => {
        try {
            const data = await authApi.login(loginStr, password);
            setToken(data.token);
            setUser(data.user);
            localStorage.setItem('auth_token', data.token);
            localStorage.setItem('user', JSON.stringify(data.user));
            return true;
        } catch (error) {
            console.error('Login failed:', error);
            return false;
        }
    };

    const logout = () => {
        setToken(null);
        setUser(null);
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user');
    };

    const perms = computePermissions(user);

    const hasProjectAccess = (projectId: string, level = 'read'): boolean => {
        if (!user) return false;
        if (perms.canEditProjectData || perms.canEditWbs) return true;
        const access = user.projectAccess?.find((a: any) => a.projectId === projectId);
        if (!access) return false;
        if (level === 'read') return true;
        return access.permissionLevel === level || access.permissionLevel === 'write_meta';
    };

    const hasDepartmentAccess = (departmentId: string, level = 'read'): boolean => {
        if (!user) return false;
        if (perms.isAdmin) return true;
        if (perms.canEditAllocations) return true;
        const access = user.departmentAccess?.find((a: any) => a.departmentId === departmentId);
        if (!access) return false;
        if (level === 'read') return true;
        return access.permissionLevel === level;
    };

    return (
        <AuthContext.Provider value={{
            user,
            token,
            isAuthenticated: !!token,
            isLoading,
            ...perms,
            roleLabel: ROLE_LABELS[user?.role ?? ''] ?? (user?.isSuperadmin ? 'Администратор' : 'Пользователь'),
            login,
            logout,
            hasProjectAccess,
            hasDepartmentAccess,
        }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = (): AuthContextType => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
