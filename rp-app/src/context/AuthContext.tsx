import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authApi } from '../api/client';

interface User {
    id: string;
    login: string;
    isSuperadmin: boolean;
    canEditProjectList: boolean;
    canEditEmployeeList: boolean;
    projectAccess?: any[];
    departmentAccess?: any[];
}

interface AuthContextType {
    user: User | null;
    token: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    login: (loginStr: string, password: string) => Promise<boolean>;
    logout: () => void;
    hasProjectAccess: (projectId: string, level?: string) => boolean;
    hasDepartmentAccess: (departmentId: string, level?: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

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

    const hasProjectAccess = (projectId: string, level = 'read'): boolean => {
        if (!user) return false;
        if (user.isSuperadmin) return true;
        const access = user.projectAccess?.find((a: any) => a.projectId === projectId);
        if (!access) return false;
        if (level === 'read') return true;
        return access.permissionLevel === level || access.permissionLevel === 'write_meta';
    };

    const hasDepartmentAccess = (departmentId: string, level = 'read'): boolean => {
        if (!user) return false;
        if (user.isSuperadmin) return true;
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
