
export const PROJECTS = [
    { id: 'p1', name: 'Система Управления Ресурсами (ERP)', contractCode: 'D-2024-001', stages: ['Аналитика', 'Разработка MVP', 'Тестирование', 'Внедрение'] },
    { id: 'p2', name: 'Портал Самообслуживания Клиентов', contractCode: 'D-2024-002', stages: ['Дизайн', 'Фронтенд', 'Бэкенд', 'Интеграция'] },
];

export const DEPARTMENTS = [
    { id: 'd1', name: 'Департамент Разработки' },
    { id: 'd2', name: 'Департамент Аналитики' },
    { id: 'd3', name: 'Департамент Тестирования' },
    { id: 'd4', name: 'Управление Проектами' },
];

export const ROLES = {
    ANALYST: 'Аналитик',
    BACKEND: 'Бэкенд Разработчик',
    FRONTEND: 'Фронтенд Разработчик',
    FULLSTACK: 'Фуллстек Разработчик',
    DEVOPS: 'DevOps Инженер',
    QA: 'QA Инженер',
    MANAGER: 'Менеджер Проекта',
};

export const GRADES = ['Junior', 'Middle', 'Senior', 'Lead'];

export const EMPLOYEES = [
    { id: 'e1', name: 'Иванов Иван', role: ROLES.BACKEND, grade: 'Senior', departmentId: 'd1', projectLoad: [{ projectId: 'p1', load: 50 }, { projectId: 'p2', load: 50 }] },
    { id: 'e2', name: 'Петров Петр', role: ROLES.FRONTEND, grade: 'Middle', departmentId: 'd1', projectLoad: [{ projectId: 'p1', load: 100 }] },
    { id: 'e3', name: 'Сидорова Анна', role: ROLES.ANALYST, grade: 'Senior', departmentId: 'd2', projectLoad: [{ projectId: 'p1', load: 30 }] },
    { id: 'e4', name: 'Козлов Дмитрий', role: ROLES.QA, grade: 'Middle', departmentId: 'd3', projectLoad: [{ projectId: 'p2', load: 100 }] },
    { id: 'e5', name: 'Смирнова Елена', role: ROLES.MANAGER, grade: 'Lead', departmentId: 'd4', projectLoad: [{ projectId: 'p1', load: 20 }] },
];

export const TASKS = [
    {
        id: 't1',
        projectId: 'p1',
        stage: 'Разработка MVP',
        system: 'Ядро',
        epic: 'Аутентификация',
        result: 'Сервис Auth',
        complexity: 3, // Global
        complexities: {
            analytics: 2,
            backend: 3,
            frontend: 2,
            qa: 2,
            devops: 1,
            manager: 1
        },
        efforts: {
            analytics: 10,
            backend: 40,
            frontend: 20,
            fullstack: 0,
            devops: 10,
            qa: 20,
            manager: 10
        },
        description: {
            analytics: 'Сбор требований по OAuth2',
            backend: 'Реализация JWT, Refresh tokens',
            frontend: 'Формы входа, регистрации, восстановления',
            devops: 'Настройка Keycloak',
            qa: 'Автотесты API и UI',
            manager: 'Координация'
        },
        priority: 9.5,
        status: 75,
        dates: {
            start: '2024-01-10',
            analyticsEnd: '2024-01-15',
            backendEnd: '2024-01-25',
            frontendEnd: '2024-01-28',
            testingEnd: '2024-02-05',
            release: '2024-02-10',
            acceptance: '2024-02-15'
        }
    },
    {
        id: 't2',
        projectId: 'p1',
        stage: 'Разработка MVP',
        system: 'Модуль Проекты',
        epic: 'CRUD Проектов',
        result: 'API и UI для проектов',
        complexity: 2,
        complexities: {
            analytics: 1,
            backend: 2,
            frontend: 2,
            qa: 1,
            devops: 1,
            manager: 1
        },
        efforts: {
            analytics: 5,
            backend: 20,
            frontend: 30,
            fullstack: 0,
            devops: 5,
            qa: 15,
            manager: 5
        },
        description: {
            analytics: 'Описание модели данных',
            backend: 'CRUD API endpoints',
            frontend: 'Таблица проектов, модалки создания/редактирования',
            devops: 'Миграции БД',
            qa: 'Функциональное тестирование',
            manager: 'Контроль сроков'
        },
        priority: 8.0,
        status: 30,
        dates: {
            start: '2024-02-01',
            analyticsEnd: '2024-02-03',
            backendEnd: '2024-02-10',
            frontendEnd: '2024-02-15',
            testingEnd: '2024-02-20',
            release: '2024-02-25',
            acceptance: '2024-02-28'
        }
    }
];
