import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

const api = axios.create({
    baseURL: API_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

// Add auth token to requests
api.interceptors.request.use((config) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// Handle 401 errors
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (error.response?.status === 401) {
            localStorage.removeItem('auth_token');
            localStorage.removeItem('user');
            window.location.href = '/login';
        }
        return Promise.reject(error);
    }
);

// ========== AUTH ==========
export const authApi = {
    login: async (login: string, password: string) => {
        const res = await api.post('/auth/login', { login, password });
        return res.data;
    },
    getMe: async () => {
        const res = await api.get('/auth/me');
        return res.data;
    },
};

// ========== DEPARTMENTS ==========
export const departmentsApi = {
    getAll: async () => {
        const res = await api.get('/departments');
        return res.data;
    },
    getById: async (id: string) => {
        const res = await api.get(`/departments/${id}`);
        return res.data;
    },
    create: async (data: { name: string }) => {
        const res = await api.post('/departments', data);
        return res.data;
    },
    update: async (id: string, data: { name: string }) => {
        const res = await api.put(`/departments/${id}`, data);
        return res.data;
    },
    delete: async (id: string) => {
        await api.delete(`/departments/${id}`);
    },
};

// ========== EMPLOYEES ==========
export const employeesApi = {
    getAll: async () => {
        const res = await api.get('/employees');
        return res.data;
    },
    getById: async (id: string) => {
        const res = await api.get(`/employees/${id}`);
        return res.data;
    },
    create: async (data: any) => {
        const res = await api.post('/employees', data);
        return res.data;
    },
    update: async (id: string, data: any) => {
        const res = await api.put(`/employees/${id}`, data);
        return res.data;
    },
    delete: async (id: string) => {
        await api.delete(`/employees/${id}`);
    },
};

// ========== ROLES (Technical Roles) ==========
export const rolesApi = {
    getAll: async () => {
        const res = await api.get('/roles');
        return res.data;
    },
    getById: async (id: string) => {
        const res = await api.get(`/roles/${id}`);
        return res.data;
    },
    create: async (data: { name: string }) => {
        const res = await api.post('/roles', data);
        return res.data;
    },
    update: async (id: string, data: { name: string }) => {
        const res = await api.put(`/roles/${id}`, data);
        return res.data;
    },
    delete: async (id: string) => {
        await api.delete(`/roles/${id}`);
    },
};

// ========== ERP ROLES ==========
export const erpRolesApi = {
    getAll: async () => {
        const res = await api.get('/erp-roles');
        return res.data;
    },
    getById: async (id: string) => {
        const res = await api.get(`/erp-roles/${id}`);
        return res.data;
    },
    create: async (data: { name: string }) => {
        const res = await api.post('/erp-roles', data);
        return res.data;
    },
    update: async (id: string, data: { name: string }) => {
        const res = await api.put(`/erp-roles/${id}`, data);
        return res.data;
    },
    delete: async (id: string) => {
        await api.delete(`/erp-roles/${id}`);
    },
};

// ========== STAGES ==========
export const stagesApi = {
    getAll: async (projectId?: string) => {
        const res = await api.get('/stages', { params: projectId ? { projectId } : {} });
        return res.data;
    },
    getById: async (id: string) => {
        const res = await api.get(`/stages/${id}`);
        return res.data;
    },
    create: async (data: { projectId: string; name: string; erpName?: string; startDate?: string; endDate?: string }) => {
        const res = await api.post('/stages', data);
        return res.data;
    },
    update: async (id: string, data: any) => {
        const res = await api.put(`/stages/${id}`, data);
        return res.data;
    },
    delete: async (id: string) => {
        await api.delete(`/stages/${id}`);
    },
};

// ========== PROJECTS ==========
export const projectsApi = {
    getAll: async () => {
        const res = await api.get('/projects');
        return res.data;
    },
    getById: async (id: string) => {
        const res = await api.get(`/projects/${id}`);
        return res.data;
    },
    getWBS: async (projectId: string) => {
        const res = await api.get(`/projects/${projectId}/wbs`);
        return res.data;
    },
    create: async (data: any) => {
        const res = await api.post('/projects', data);
        return res.data;
    },
    update: async (id: string, data: any) => {
        const res = await api.put(`/projects/${id}`, data);
        return res.data;
    },
    delete: async (id: string) => {
        await api.delete(`/projects/${id}`);
    },
};

// ========== TASKS ==========
export const tasksApi = {
    getAll: async () => {
        const res = await api.get('/tasks');
        return res.data;
    },
    create: async (data: any) => {
        const res = await api.post('/tasks', data);
        return res.data;
    },
    update: async (id: string, data: any) => {
        const res = await api.put(`/tasks/${id}`, data);
        return res.data;
    },
    delete: async (id: string) => {
        await api.delete(`/tasks/${id}`);
    },
};

// ========== ALLOCATIONS ==========
export const allocationsApi = {
    getAll: async (params?: { departmentId?: string; year?: number; month?: number }) => {
        const res = await api.get('/allocations', { params });
        return res.data;
    },
    upsert: async (data: { employeeId: string; projectId: string; year: number; month: number; hours: number }) => {
        const res = await api.post('/allocations', data);
        return res.data;
    },
    delete: async (id: string) => {
        await api.delete(`/allocations/${id}`);
    },
};

// ========== ANALYTICS ==========
export const analyticsApi = {
    getCapacityVsLoad: async (departmentId: string, year: number) => {
        const res = await api.get('/analytics/capacity-vs-load', { params: { departmentId, year } });
        return res.data;
    },
    getDictionaries: async () => {
        const res = await api.get('/analytics/dictionaries');
        return res.data;
    },
};

// ========== EPICS ==========
export const epicsApi = {
    getAll: async (projectId: string) => {
        const res = await api.get('/epics', { params: { projectId } });
        return res.data;
    },
    create: async (data: { projectId: string; name: string; kaitenId?: string }) => {
        const res = await api.post('/epics', data);
        return res.data;
    },
    update: async (id: string, data: { name: string; kaitenId?: string }) => {
        const res = await api.put(`/epics/${id}`, data);
        return res.data;
    },
    delete: async (id: string) => {
        await api.delete(`/epics/${id}`);
    },
};

// ========== WBS VERSIONS ==========
export const wbsVersionsApi = {
    list: async (projectId: string): Promise<{ versions: any[]; actualVersionId: string | null }> => {
        const res = await api.get(`/projects/${projectId}/wbs-versions`);
        return res.data;
    },
    getData: async (projectId: string, versionId: string) => {
        const res = await api.get(`/projects/${projectId}/wbs-versions/${versionId}/data`);
        return res.data;
    },
    create: async (projectId: string, label?: string) => {
        const res = await api.post(`/projects/${projectId}/wbs-versions`, { label });
        return res.data;
    },
    setActual: async (projectId: string, versionId: string) => {
        const res = await api.post(`/projects/${projectId}/wbs-versions/${versionId}/set-actual`);
        return res.data;
    },
};

// ========== KAITEN ==========
export const kaitenApi = {
    getSettings: async (): Promise<{ enabled: boolean; baseUrl: string | null }> => {
        const res = await api.get('/kaiten/settings');
        return res.data;
    },
    getUsers: async (): Promise<{ id: number; fullName: string; email: string | null }[]> => {
        const res = await api.get('/kaiten/users');
        return res.data;
    },
    sync: async (params?: { taskId?: string; projectId?: string }) => {
        const res = await api.post('/kaiten/sync', params || {});
        return res.data;
    },
    getSpentSummary: async (params: { departmentId?: string; from: string; to: string }) => {
        const res = await api.get('/kaiten/spent-summary', { params });
        return res.data;
    },
};

// ========== ADMIN ==========
export type SystemRole = 'ADMIN' | 'MP' | 'RIP' | 'GIP' | 'USER';

export interface AdminUser {
    id: string;
    login: string;
    role: SystemRole;
    isSuperadmin: boolean;
    canEditProjectList: boolean;
    canEditEmployeeList: boolean;
    createdAt: string;
}

export interface AuditLogItem {
    id: string;
    userId: string | null;
    userLogin: string | null;
    action: string;
    entityType: string | null;
    entityId: string | null;
    details: any;
    ip: string | null;
    createdAt: string;
}

export interface AdminUserPayload {
    login: string;
    password?: string;
    role?: SystemRole;
}

export const adminApi = {
    importStaff: async (file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const res = await api.post('/admin/import-staff', formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return res.data;
    },
    importWBS: async (projectId: string, file: File) => {
        const formData = new FormData();
        formData.append('file', file);
        const res = await api.post(`/admin/import-wbs/${projectId}`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return res.data;
    },

    // ===== Управление пользователями (только админ) =====
    getUsers: async (): Promise<AdminUser[]> => {
        const res = await api.get('/admin/users');
        return res.data;
    },
    createUser: async (data: AdminUserPayload): Promise<AdminUser> => {
        const res = await api.post('/admin/users', data);
        return res.data;
    },
    updateUser: async (id: string, data: AdminUserPayload): Promise<AdminUser> => {
        const res = await api.put(`/admin/users/${id}`, data);
        return res.data;
    },
    deleteUser: async (id: string): Promise<void> => {
        await api.delete(`/admin/users/${id}`);
    },

    // ===== Журнал действий (только админ) =====
    getAuditLogs: async (params?: {
        page?: number;
        limit?: number;
        userId?: string;
        action?: string;
        entityType?: string;
        entityId?: string;
        dateFrom?: string;
        dateTo?: string;
    }): Promise<{ total: number; page: number; limit: number; items: AuditLogItem[] }> => {
        const res = await api.get('/admin/audit-logs', { params });
        return res.data;
    },
};

export default api;
