"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const client_1 = require("@prisma/client");
const bcrypt = __importStar(require("bcryptjs"));
const prisma = new client_1.PrismaClient();
// Технологические роли из ТЗ
const TECH_ROLES = [
    'Проектировщик',
    'Внедренец',
    'Аналитик',
    'Модельер',
    'Бэкенд Py',
    'Бэкенд C#',
    'Фуллстек',
    'Фронтенд',
    'QA',
    'CICD',
    'Главный инженер проекта',
    'Специалист по расчетам режимов',
    'Специалист по расчетам РЗА',
    'Аналитик по режимам',
    'Архитектор',
    'Аналитик расчеты',
    'Аналитик расчеты 2.0',
];
// ERP роли (базовый набор)
const ERP_ROLES = [
    'Инженер',
    'Ведущий инженер',
    'Главный специалист',
    'Руководитель направления',
    'Начальник отдела',
];
async function main() {
    console.log('🌱 Seeding database...');
    // --- Технологические роли ---
    const roles = await Promise.all(TECH_ROLES.map(name => prisma.role.upsert({ where: { name }, update: {}, create: { name } })));
    console.log(`  ✓ ${roles.length} Technical Roles created`);
    // --- ERP роли ---
    const erpRoles = await Promise.all(ERP_ROLES.map(name => prisma.eRPRole.upsert({ where: { name }, update: {}, create: { name } })));
    console.log(`  ✓ ${erpRoles.length} ERP Roles created`);
    // --- Grades ---
    const grades = await Promise.all([
        prisma.grade.upsert({ where: { name: 'Junior' }, update: {}, create: { name: 'Junior' } }),
        prisma.grade.upsert({ where: { name: 'Middle' }, update: {}, create: { name: 'Middle' } }),
        prisma.grade.upsert({ where: { name: 'Senior' }, update: {}, create: { name: 'Senior' } }),
        prisma.grade.upsert({ where: { name: 'Lead' }, update: {}, create: { name: 'Lead' } }),
    ]);
    console.log('  ✓ Grades created');
    // --- Departments ---
    const deptDev = await prisma.department.upsert({
        where: { id: 'dept-dev' },
        update: {},
        create: { id: 'dept-dev', name: 'Департамент Разработки' },
    });
    const deptAnalytics = await prisma.department.upsert({
        where: { id: 'dept-analytics' },
        update: {},
        create: { id: 'dept-analytics', name: 'Департамент Аналитики' },
    });
    const deptQA = await prisma.department.upsert({
        where: { id: 'dept-qa' },
        update: {},
        create: { id: 'dept-qa', name: 'Департамент Тестирования' },
    });
    const deptPM = await prisma.department.upsert({
        where: { id: 'dept-pm' },
        update: {},
        create: { id: 'dept-pm', name: 'Управление Проектами' },
    });
    console.log('  ✓ Departments created');
    // --- Projects ---
    const project1 = await prisma.project.upsert({
        where: { id: 'proj-erp' },
        update: {},
        create: {
            id: 'proj-erp',
            name: 'Система Управления Ресурсами (ERP)',
            contractCode: 'D-2024-001',
        },
    });
    const project2 = await prisma.project.upsert({
        where: { id: 'proj-portal' },
        update: {},
        create: {
            id: 'proj-portal',
            name: 'Портал Самообслуживания Клиентов',
            contractCode: 'D-2024-002',
        },
    });
    console.log('  ✓ Projects created');
    // --- Stages ---
    const stages1 = await Promise.all([
        prisma.stage.upsert({
            where: { id: 'stage-erp-1' },
            update: {},
            create: { id: 'stage-erp-1', projectId: project1.id, name: 'Аналитика', erpName: 'Этап 1', startDate: new Date('2024-01-01'), endDate: new Date('2024-02-01') },
        }),
        prisma.stage.upsert({
            where: { id: 'stage-erp-2' },
            update: {},
            create: { id: 'stage-erp-2', projectId: project1.id, name: 'Разработка MVP', erpName: 'Этап 2', startDate: new Date('2024-02-01'), endDate: new Date('2024-04-01') },
        }),
        prisma.stage.upsert({
            where: { id: 'stage-erp-3' },
            update: {},
            create: { id: 'stage-erp-3', projectId: project1.id, name: 'Тестирование', erpName: 'Этап 3', startDate: new Date('2024-04-01'), endDate: new Date('2024-05-01') },
        }),
    ]);
    console.log('  ✓ Stages created for project1');
    // --- Project Roles ---
    const backendPyRole = roles.find(r => r.name === 'Бэкенд Py');
    const frontendRole = roles.find(r => r.name === 'Фронтенд');
    const analystRole = roles.find(r => r.name === 'Аналитик');
    const qaRole = roles.find(r => r.name === 'QA');
    await Promise.all([
        prisma.projectRole.upsert({
            where: { projectId_roleId: { projectId: project1.id, roleId: backendPyRole.id } },
            update: {},
            create: { projectId: project1.id, roleId: backendPyRole.id },
        }),
        prisma.projectRole.upsert({
            where: { projectId_roleId: { projectId: project1.id, roleId: frontendRole.id } },
            update: {},
            create: { projectId: project1.id, roleId: frontendRole.id },
        }),
        prisma.projectRole.upsert({
            where: { projectId_roleId: { projectId: project1.id, roleId: analystRole.id } },
            update: {},
            create: { projectId: project1.id, roleId: analystRole.id },
        }),
        prisma.projectRole.upsert({
            where: { projectId_roleId: { projectId: project1.id, roleId: qaRole.id } },
            update: {},
            create: { projectId: project1.id, roleId: qaRole.id },
        }),
    ]);
    console.log('  ✓ Project Roles assigned');
    // --- Employees ---
    const senior = grades.find(g => g.name === 'Senior');
    const middle = grades.find(g => g.name === 'Middle');
    const lead = grades.find(g => g.name === 'Lead');
    const erpEngineer = erpRoles.find(r => r.name === 'Инженер');
    const erpLeadEngineer = erpRoles.find(r => r.name === 'Ведущий инженер');
    const emp1 = await prisma.employee.upsert({
        where: { id: 'emp-ivanov' },
        update: {},
        create: { id: 'emp-ivanov', fullName: 'Иванов Иван', departmentId: deptDev.id, roleId: backendPyRole.id, gradeId: senior.id, erpRoleId: erpLeadEngineer.id, rate: 100 },
    });
    const emp2 = await prisma.employee.upsert({
        where: { id: 'emp-petrov' },
        update: {},
        create: { id: 'emp-petrov', fullName: 'Петров Петр', departmentId: deptDev.id, roleId: frontendRole.id, gradeId: middle.id, erpRoleId: erpEngineer.id, rate: 100 },
    });
    const emp3 = await prisma.employee.upsert({
        where: { id: 'emp-sidorova' },
        update: {},
        create: { id: 'emp-sidorova', fullName: 'Сидорова Анна', departmentId: deptAnalytics.id, roleId: analystRole.id, gradeId: senior.id, erpRoleId: erpLeadEngineer.id, rate: 100 },
    });
    const emp4 = await prisma.employee.upsert({
        where: { id: 'emp-kozlov' },
        update: {},
        create: { id: 'emp-kozlov', fullName: 'Козлов Дмитрий', departmentId: deptQA.id, roleId: qaRole.id, gradeId: middle.id, erpRoleId: erpEngineer.id, rate: 50 },
    });
    console.log('  ✓ Employees created');
    // --- Allocations (Example: January 2024) ---
    await prisma.allocation.upsert({
        where: { employeeId_projectId_year_month: { employeeId: emp1.id, projectId: project1.id, year: 2024, month: 1 } },
        update: {},
        create: { employeeId: emp1.id, projectId: project1.id, year: 2024, month: 1, hours: 80 },
    });
    await prisma.allocation.upsert({
        where: { employeeId_projectId_year_month: { employeeId: emp1.id, projectId: project2.id, year: 2024, month: 1 } },
        update: {},
        create: { employeeId: emp1.id, projectId: project2.id, year: 2024, month: 1, hours: 80 },
    });
    await prisma.allocation.upsert({
        where: { employeeId_projectId_year_month: { employeeId: emp2.id, projectId: project1.id, year: 2024, month: 1 } },
        update: {},
        create: { employeeId: emp2.id, projectId: project1.id, year: 2024, month: 1, hours: 160 },
    });
    console.log('  ✓ Allocations created');
    // --- Epics ---
    const epic1 = await prisma.epic.upsert({
        where: { id: 'epic-auth' },
        update: {},
        create: { id: 'epic-auth', projectId: project1.id, name: 'Аутентификация', kaitenId: 'K-123' },
    });
    console.log('  ✓ Epics created');
    // --- Tasks ---
    const task1 = await prisma.task.upsert({
        where: { id: 'task-auth' },
        update: {},
        create: {
            id: 'task-auth',
            projectId: project1.id,
            stageId: stages1[1].id, // Разработка MVP
            epicId: epic1.id,
            system: 'Ядро',
            result: 'Сервис Auth',
            value: 'Безопасный вход в систему',
            externalLink: 'https://jira.example.com/TASK-123',
            priority: 9.5,
            statusPercent: 75,
            complexityGlobal: 3,
            startDate: new Date('2024-01-10'),
            releaseDate: new Date('2024-02-10'),
        },
    });
    // Role estimates for task1
    await prisma.taskRoleEstimate.upsert({
        where: { taskId_roleId: { taskId: task1.id, roleId: analystRole.id } },
        update: {},
        create: { taskId: task1.id, roleId: analystRole.id, hoursEstimate: 10, complexity: 2, description: 'Сбор требований OAuth2', milestoneDate: new Date('2024-01-15') },
    });
    await prisma.taskRoleEstimate.upsert({
        where: { taskId_roleId: { taskId: task1.id, roleId: backendPyRole.id } },
        update: {},
        create: { taskId: task1.id, roleId: backendPyRole.id, hoursEstimate: 40, complexity: 3, description: 'JWT, Refresh tokens', milestoneDate: new Date('2024-01-25') },
    });
    await prisma.taskRoleEstimate.upsert({
        where: { taskId_roleId: { taskId: task1.id, roleId: frontendRole.id } },
        update: {},
        create: { taskId: task1.id, roleId: frontendRole.id, hoursEstimate: 20, complexity: 2, description: 'Формы входа', milestoneDate: new Date('2024-01-28') },
    });
    await prisma.taskRoleEstimate.upsert({
        where: { taskId_roleId: { taskId: task1.id, roleId: qaRole.id } },
        update: {},
        create: { taskId: task1.id, roleId: qaRole.id, hoursEstimate: 20, complexity: 2, description: 'Автотесты', milestoneDate: new Date('2024-02-05') },
    });
    console.log('  ✓ Tasks & role estimates created');
    // --- Task Assignments ---
    await prisma.taskAssignment.upsert({
        where: { taskId_employeeId_roleId: { taskId: task1.id, employeeId: emp1.id, roleId: backendPyRole.id } },
        update: {},
        create: { taskId: task1.id, employeeId: emp1.id, roleId: backendPyRole.id, percentage: 100 },
    });
    await prisma.taskAssignment.upsert({
        where: { taskId_employeeId_roleId: { taskId: task1.id, employeeId: emp2.id, roleId: frontendRole.id } },
        update: {},
        create: { taskId: task1.id, employeeId: emp2.id, roleId: frontendRole.id, percentage: 100 },
    });
    await prisma.taskAssignment.upsert({
        where: { taskId_employeeId_roleId: { taskId: task1.id, employeeId: emp3.id, roleId: analystRole.id } },
        update: {},
        create: { taskId: task1.id, employeeId: emp3.id, roleId: analystRole.id, percentage: 100 },
    });
    console.log('  ✓ Task Assignments created');
    // --- Users ---
    const passwordHash = await bcrypt.hash('admin', 10);
    await prisma.user.upsert({
        where: { login: 'admin' },
        update: {},
        create: {
            login: 'admin',
            passwordHash,
            isSuperadmin: true,
            canEditProjectList: true,
            canEditEmployeeList: true,
        },
    });
    const userPasswordHash = await bcrypt.hash('user123', 10);
    const regularUser = await prisma.user.upsert({
        where: { login: 'pm_user' },
        update: {},
        create: {
            login: 'pm_user',
            passwordHash: userPasswordHash,
            isSuperadmin: false,
            canEditProjectList: false,
            canEditEmployeeList: false,
        },
    });
    // Give pm_user access to project1 WBS
    await prisma.projectAccess.upsert({
        where: { userId_projectId: { userId: regularUser.id, projectId: project1.id } },
        update: {},
        create: { userId: regularUser.id, projectId: project1.id, permissionLevel: 'write_wbs' },
    });
    console.log('  ✓ Users created (admin/admin, pm_user/user123)');
    console.log('✅ Seeding complete!');
}
main()
    .catch((e) => {
    console.error(e);
    process.exit(1);
})
    .finally(async () => {
    await prisma.$disconnect();
});
//# sourceMappingURL=seed.js.map