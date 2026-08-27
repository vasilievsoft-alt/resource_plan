import { Router, Response } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import bcrypt from 'bcryptjs';
import { authMiddleware, AuthRequest, isAdmin, canEditWbsRole } from '../middleware/auth';
import prisma from '../db';
import { createWbsVersion } from '../services/wbsVersion';
import { logAction, AuditActions } from '../services/audit';

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post('/import-staff', authMiddleware, upload.single('file'), async (req: AuthRequest, res: Response) => {
    try {
        // Импорт справочника сотрудников — только админ
        if (!isAdmin(req.user)) {
            return res.status(403).json({ error: 'Forbidden: Только администратор может импортировать сотрудников' });
        }

        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
        const sheetName = "Команда";
        const worksheet = workbook.Sheets[sheetName];

        if (!worksheet) {
            return res.status(400).json({ error: `Sheet "${sheetName}" not found` });
        }

        // Convert to array of arrays (A=0, B=1, C=2, D=3, E=4)
        const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];

        const results = {
            departmentsCreated: 0,
            erpRolesCreated: 0,
            techRolesCreated: 0,
            employeesCreated: 0,
            skipped: 0,
            errors: [] as string[]
        };

        // Cache for lookup
        const deptMap = new Map<string, string>();
        const erpRoleMap = new Map<string, string>();
        const techRoleMap = new Map<string, string>();

        // Ensure we have at least one grade (required by Employee model)
        let defaultGrade = await prisma.grade.findFirst();
        if (!defaultGrade) {
            defaultGrade = await prisma.grade.create({ data: { name: 'Default' } });
        }

        // First pass: Import Departments, ERP Roles, Tech Roles
        for (let i = 0; i < data.length; i++) {
            const row = data[i];
            if (!row || row.length === 0) continue;

            const deptName = row[0]?.toString().trim();
            const fullName = row[1]?.toString().trim();
            const erpRoleName = row[2]?.toString().trim();
            const techRoleName = row[4]?.toString().trim();

            // 1.1 Departments
            if (deptName && fullName && erpRoleName) {
                if (!deptMap.has(deptName)) {
                    let dept = await prisma.department.findFirst({ where: { name: deptName } });
                    if (!dept) {
                        dept = await prisma.department.create({ data: { name: deptName } });
                        results.departmentsCreated++;
                    }
                    deptMap.set(deptName, dept.id);
                }
            }

            // 2.1 ERP Roles
            if (erpRoleName && deptName && fullName) {
                if (!erpRoleMap.has(erpRoleName)) {
                    let erpRole = await prisma.eRPRole.findFirst({ where: { name: erpRoleName } });
                    if (!erpRole) {
                        erpRole = await prisma.eRPRole.create({ data: { name: erpRoleName } });
                        results.erpRolesCreated++;
                    }
                    erpRoleMap.set(erpRoleName, erpRole.id);
                }
            }

            // 3.1 Tech Roles
            if (techRoleName && deptName && fullName) {
                if (!techRoleMap.has(techRoleName)) {
                    let techRole = await prisma.role.findFirst({ where: { name: techRoleName } });
                    if (!techRole) {
                        techRole = await prisma.role.create({ data: { name: techRoleName } });
                        results.techRolesCreated++;
                    }
                    techRoleMap.set(techRoleName, techRole.id);
                }
            }
        }

        // Second pass: Import Employees
        for (let i = 0; i < data.length; i++) {
            const row = data[i];
            if (!row || row.length === 0) continue;

            const deptName = row[0]?.toString().trim();
            const fullName = row[1]?.toString().trim();
            const erpRoleName = row[2]?.toString().trim();
            const rateRaw = row[3];
            const techRoleName = row[4]?.toString().trim();

            // Condition for employee import: A and C must have values
            if (fullName && deptName && erpRoleName) {
                const existingEmployee = await prisma.employee.findFirst({ where: { fullName } });
                if (existingEmployee) {
                    results.skipped++;
                    continue;
                }

                const deptId = deptMap.get(deptName);
                const erpRoleId = erpRoleMap.get(erpRoleName);
                const techRoleId = techRoleName ? techRoleMap.get(techRoleName) : null;

                if (!deptId || !erpRoleId) {
                    results.errors.push(`Row ${i + 1}: Missing department or ERP role record.`);
                    continue;
                }

                // If tech role is missing, we must find a default because Employee.roleId is required
                let finalTechRoleId = techRoleId;
                if (!finalTechRoleId) {
                    const anyRole = await prisma.role.findFirst();
                    if (!anyRole) {
                        results.errors.push(`Row ${i + 1}: No technical roles exist in DB to assign.`);
                        continue;
                    }
                    finalTechRoleId = anyRole.id;
                }

                // Rate: from 0 to 1, multiply by 100
                let rate = 100;
                if (typeof rateRaw === 'number') {
                    rate = Math.round(rateRaw * 100);
                }

                await prisma.employee.create({
                    data: {
                        fullName: fullName,
                        departmentId: deptId,
                        erpRoleId: erpRoleId,
                        roleId: finalTechRoleId,
                        gradeId: defaultGrade.id,
                        rate: rate
                    }
                });
                results.employeesCreated++;
            }
        }

        await logAction(req, AuditActions.IMPORT_STAFF, 'employee', null, {
            file: req.file?.originalname,
            departmentsCreated: results.departmentsCreated,
            erpRolesCreated: results.erpRolesCreated,
            techRolesCreated: results.techRolesCreated,
            employeesCreated: results.employeesCreated,
            skipped: results.skipped,
            errors: results.errors.length,
        });

        res.json({ message: 'Import completed', results });
    } catch (error: any) {
        console.error('Import error:', error);
        res.status(500).json({ error: error.message || 'Import failed' });
    }
});

// Helper to parse dates like 01.01.2026
const parseExcelDate = (val: any): Date | null => {
    if (!val) return null;
    if (val instanceof Date) return val;
    if (typeof val === 'number') {
        // Excel numeric date
        return new Date((val - 25569) * 86400 * 1000);
    }
    if (typeof val === 'string') {
        const parts = val.split('.');
        if (parts.length === 3) {
            return new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
        }
        const d = new Date(val);
        return isNaN(d.getTime()) ? null : d;
    }
    return null;
};

// Helper to map complexity text to number
const mapComplexity = (text: any): number => {
    const s = String(text || '').trim().toLowerCase();
    if (s.includes('понят')) return 1;
    if (s.includes('сложн')) return 2;
    if (s.includes('комплекс')) return 3;
    if (s.includes('хаотич')) return 4;
    return 1;
};

// Map column letters to indices (0-indexed)
// A=0, B=1, C=2, D=3, E=4, F=5, G=6, H=7, I=8, J=9, K=10, L=11, M=12, N=13, O=14, P=15, Q=16...
const col = (letter: string): number => {
    let column = 0;
    for (let i = 0; i < letter.length; i++) {
        column += (letter.charCodeAt(i) - 64) * Math.pow(26, letter.length - i - 1);
    }
    return column - 1;
};

router.post('/import-wbs/:projectId', authMiddleware, upload.single('file'), async (req: AuthRequest, res: Response) => {
    try {
        const { projectId } = req.params;
        if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

        // Импорт ВБС — админ, РИП, ГИП (либо write_meta доступ к проекту)
        let canImportWbs = canEditWbsRole(req.user);
        if (!canImportWbs && req.user) {
            const access = await prisma.projectAccess.findUnique({
                where: { userId_projectId: { userId: req.user.id, projectId } },
            });
            canImportWbs = !!access && access.permissionLevel === 'write_meta';
        }
        if (!canImportWbs) {
            return res.status(403).json({ error: 'Forbidden: Нет прав на импорт ВБС' });
        }

        const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true });
        const sheetName = "Оценка ТРЗ";
        const worksheet = workbook.Sheets[sheetName];
        if (!worksheet) return res.status(400).json({ error: `Sheet "${sheetName}" not found` });

        const data = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: null }) as any[][];
        if (data.length < 6) return res.status(400).json({ error: 'Sheet is too short' });

        console.log(`WBS Import: Starting import for project ${projectId}, total rows: ${data.length}`);

        // 1. Validate Project (Handle potential mock IDs from frontend like p1, p17688...)
        let actualProjectId = projectId;
        const project = await prisma.project.findUnique({ where: { id: projectId } });

        if (!project) {
            console.log(`WBS Import: Project ${projectId} not found, searching for fallback...`);

            // Try to find the ERP project by name or use the one with ID 'proj-erp'
            const erpProject = await prisma.project.findFirst({
                where: {
                    OR: [
                        { name: { contains: 'Система Управления Ресурсами' } },
                        { id: 'proj-erp' }
                    ]
                }
            });

            if (erpProject) {
                actualProjectId = erpProject.id;
                console.log(`WBS Import: Mapped unknown ID ${projectId} to actual ID ${actualProjectId} ("${erpProject.name}")`);
            } else {
                // If still not found, just take the first project in the DB as a last resort
                const firstProject = await prisma.project.findFirst();
                if (firstProject) {
                    actualProjectId = firstProject.id;
                    console.log(`WBS Import: Mapped unknown ID ${projectId} to first available project ${actualProjectId} ("${firstProject.name}")`);
                } else {
                    return res.status(404).json({ error: `Project with ID ${projectId} not found and no projects exist in database to fallback to.` });
                }
            }
        }

        // Use actualProjectId throughout the rest of the function

        // Helper for normalizing names (for participant and stage/epic matching)
        const normalizeName = (name: string): string => {
            return name.toLowerCase().replace(/\s+/g, ' ').trim();
        };

        // Helper for normalizing stage/epic names (preserve original case but normalize whitespace)
        const normalizeWhitespace = (name: string): string => {
            return name.replace(/\s+/g, ' ').trim();
        };

        // Gantt chart columns: LN (Jan 2025) to NF (varies)
        // LN = col 325 (0-indexed), each column = 1 month
        const GANTT_START_COL = col('LN'); // January 2025
        const GANTT_END_COL = col('NF');   // End of Gantt
        const GANTT_START_YEAR = 2025;
        const GANTT_START_MONTH = 0; // January (0-indexed)

        // Function to get dates from Gantt chart
        const getDatesFromGantt = (row: any[]): { startDate: Date | null, endDate: Date | null } => {
            let firstMonthIdx: number | null = null;
            let lastMonthIdx: number | null = null;
            const limitCol = col('MW');

            for (let colIdx = GANTT_START_COL; colIdx <= limitCol && colIdx < row.length; colIdx++) {
                const cellVal = row[colIdx];
                const isOne = (cellVal === 1 || cellVal === '1' || (typeof cellVal === 'number' && cellVal > 0));

                if (isOne) {
                    const monthOffset = colIdx - GANTT_START_COL;
                    if (firstMonthIdx === null) {
                        firstMonthIdx = monthOffset;
                    }
                    lastMonthIdx = monthOffset;
                } else if (firstMonthIdx !== null) {
                    // Stop searching as soon as we hit an empty cell after the start date
                    break;
                }
            }

            if (firstMonthIdx === null) return { startDate: null, endDate: null };

            // Calculate actual dates
            const startYear = GANTT_START_YEAR + Math.floor((GANTT_START_MONTH + firstMonthIdx) / 12);
            const startMonth = (GANTT_START_MONTH + firstMonthIdx) % 12;
            const startDate = new Date(startYear, startMonth, 1);

            const endYear = GANTT_START_YEAR + Math.floor((GANTT_START_MONTH + lastMonthIdx!) / 12);
            const endMonth = (GANTT_START_MONTH + lastMonthIdx!) % 12;
            // Last day of the month
            const endDate = new Date(endYear, endMonth + 1, 0);

            return { startDate, endDate };
        };

        // 5. Participants mapping (Row 5 - index 4)
        const headerRow = data[4]; // Row 5
        const participantMap = new Map<string, number>(); // fullName -> colIndex
        const allEmployees = await prisma.employee.findMany();

        for (let i = 0; i < headerRow.length; i++) {
            const cellVal = String(headerRow[i] || '').trim();
            if (!cellVal) continue;
            const normalizedCell = normalizeName(cellVal);
            const emp = allEmployees.find(e => normalizeName(e.fullName) === normalizedCell);
            if (emp) {
                participantMap.set(emp.fullName, i);
            }
        }
        console.log(`WBS Import: Found ${participantMap.size} participants in header row`);

        // Cache roles
        const roles = await prisma.role.findMany();
        console.log(`WBS Import: Available roles in DB: ${roles.map(r => r.name).join(', ')}`);
        const roleByName = (name: string) => roles.find(r => r.name === name);

        // Define role to column mappings
        const roleMappings = [
            { name: 'Аналитик расчеты', cols: ['AP'] },
            { name: 'Аналитик расчеты 2.0', cols: ['BI'] },
            { name: 'Аналитик', cols: ['CE'] },
            { name: 'Модельер', cols: ['DC'] },
            { name: 'Архитектор', cols: ['DL'] },
            { name: 'Бэкенд Py', cols: ['EE'] },
            { name: 'Фуллстек', cols: ['EU'] },
            { name: 'Бэкенд C#', cols: ['FL'] },
            { name: 'Фронтенд', cols: ['FM', 'FN', 'FQ'] },
            { name: 'UI/UX', cols: ['FO'] },
            { name: 'Проектировщик', cols: ['HS'] },
            { name: 'Диспетчер', cols: ['IM'] },
            { name: 'Аналитик по режимам', cols: ['JP'] },
            { name: 'Специалист по расчетам РЗА', cols: ['KI'] },
            { name: 'Главный инженер проекта', cols: ['LM'] },
        ];

        const getVal = (row: any[], c: string) => parseFloat(row[col(c)]) || 0;

        const results = {
            stages: 0,
            stagesReused: 0,
            epics: 0,
            epicsReused: 0,
            tasks: 0,
            tasksUpdated: 0,
            rolesAssigned: 0,
            projectRolesCreated: 0,
            missingRoles: [] as string[],
            rowsProcessed: 0,
            rowsSkippedBySL: 0,
            versionCreated: null as number | null
        };
        const stageMap = new Map<string, string>(); // name -> id
        const epicMap = new Map<string, string>();  // name -> id

        // Existing tasks keyed by externalKey (concat of first 4 file columns)
        // so re-import does NOT create duplicates
        const existingTasksByKey = new Map<string, string>();
        const existingTasks = await prisma.task.findMany({
            where: { projectId: actualProjectId },
            select: { id: true, externalKey: true },
        });
        for (const et of existingTasks) {
            if (et.externalKey) existingTasksByKey.set(et.externalKey, et.id);
        }
        console.log(`WBS Import: Found ${existingTasksByKey.size} existing tasks with external keys`);

        // Pre-load existing stages and epics for this project
        const existingStages = await prisma.stage.findMany({ where: { projectId: actualProjectId } });
        const existingEpics = await prisma.epic.findMany({ where: { projectId: actualProjectId } });

        for (const stage of existingStages) {
            const normalizedName = normalizeWhitespace(stage.name);
            stageMap.set(normalizedName, stage.id);
            console.log(`WBS Import: Pre-loaded stage "${stage.name}" (normalized: "${normalizedName}") with id ${stage.id}`);
        }
        for (const epic of existingEpics) {
            const normalizedName = normalizeWhitespace(epic.name);
            epicMap.set(normalizedName, epic.id);
            console.log(`WBS Import: Pre-loaded epic "${epic.name}" (normalized: "${normalizedName}") with id ${epic.id}`);
        }
        console.log(`WBS Import: Pre-loaded ${existingStages.length} stages, ${existingEpics.length} epics`);

        const loggedMissingRoles = new Set<string>();

        // Start from row 6 (index 5), continue until STOP in column A
        for (let i = 5; i < data.length; i++) {
            const row = data[i];
            if (!row) continue;

            // Check for STOP condition in column A
            const colAValue = String(row[col('A')] || '').trim().toUpperCase();
            if (colAValue === 'STOP') {
                console.log(`WBS Import: Encountered STOP at row ${i + 1}, stopping import`);
                break;
            }

            // Check if column SL is 1. If not, skip this row
            const colSLValue = row[col('SL')];
            const isSLOne = colSLValue === 1 || colSLValue === '1' || (typeof colSLValue === 'number' && Math.round(colSLValue) === 1);
            if (!isSLOne) {
                results.rowsSkippedBySL++;
                continue;
            }

            results.rowsProcessed++;

            // 2. Metadata (Stage, Epic)
            let stageNameRaw = String(row[col('C')] || '').trim();
            if (!stageNameRaw) stageNameRaw = 'этап без названия';
            const stageName = normalizeWhitespace(stageNameRaw);

            let epicNameRaw = row[col('D')] ? String(row[col('D')]).trim() : null;
            const epicName = epicNameRaw ? normalizeWhitespace(epicNameRaw) : null;

            // Create/reuse stage
            if (!stageMap.has(stageName)) {
                try {
                    const stage = await prisma.stage.create({
                        data: {
                            projectId: actualProjectId,
                            name: stageName,
                            startDate: parseExcelDate(row[col('L')]),
                            endDate: parseExcelDate(row[col('O')])
                        }
                    });
                    stageMap.set(stageName, stage.id);
                    results.stages++;
                    console.log(`WBS Import Row ${i + 1}: Created stage "${stageName}" with id ${stage.id}`);
                } catch (stageError: any) {
                    console.error(`WBS Import Row ${i + 1}: Failed to create stage "${stageName}":`, stageError.message);
                    // Fallback: set to null so we don't try again and tasks won't be linked to invalid stage
                    stageMap.set(stageName, null as any);
                }
            } else {
                results.stagesReused++;
                const existingStageId = stageMap.get(stageName);
                console.log(`WBS Import Row ${i + 1}: Reusing stage "${stageName}" with id ${existingStageId}`);
            }

            const currentStageId = stageMap.get(stageName);
            if (!currentStageId) {
                console.warn(`WBS Import Row ${i + 1}: Stage "${stageName}" has null/undefined ID - task will not be linked to stage`);
            }

            // Create/reuse epic
            if (epicName && !epicMap.has(epicName)) {
                try {
                    const epic = await prisma.epic.create({
                        data: { projectId: actualProjectId, name: epicName }
                    });
                    epicMap.set(epicName, epic.id);
                    results.epics++;
                } catch (epicError: any) {
                    console.error(`WBS Import: Failed to create epic "${epicName}":`, epicError.message);
                    // Fallback: set to null so we don't try again and tasks won't be linked to invalid epic
                    epicMap.set(epicName, null as any);
                }
            } else if (epicName) {
                results.epicsReused++;
            }

            // 3. Task name
            let taskName = String(row[col('E')] || '').trim();
            if (!taskName) {
                taskName = `unknown (строка ${i + 1})`;
            }

            // Get dates from Gantt chart
            const ganttDates = getDatesFromGantt(row);

            // Task start date logic:
            // Priority 1: Gantt (first day of the month)
            // Priority 2: Column L
            const stageStartColumn = parseExcelDate(row[col('L')]);
            let taskStartDate: Date;

            if (ganttDates.startDate) {
                taskStartDate = ganttDates.startDate;
            } else {
                taskStartDate = stageStartColumn || new Date();
            }

            // Task release/end date logic:
            // Priority 1: Gantt (last day of the month)
            // Priority 2: Column M
            const releaseDateColumn = parseExcelDate(row[col('M')]);
            let taskReleaseDate: Date;

            if (ganttDates.endDate) {
                taskReleaseDate = ganttDates.endDate;
            } else {
                taskReleaseDate = releaseDateColumn || new Date();
            }

            // Create task
            let task;
            const taskStageId = stageMap.get(stageName);
            const taskEpicId = epicName ? epicMap.get(epicName) : null;

            // Uniqueness key: concatenation of the first 4 columns (A, B, C, D)
            const externalKey = [row[col('A')], row[col('B')], row[col('C')], row[col('D')]]
                .map(v => String(v ?? '').trim())
                .join('|');

            const taskData = {
                stageId: taskStageId || undefined,
                epicId: taskEpicId || undefined,
                subProject: String(row[col('B')] || '').trim(),
                result: taskName,
                workVolume: String(row[col('F')] || '').trim(),
                value: String(row[col('I')] || '').trim(),
                complexityGlobal: mapComplexity(row[col('K')]),
                releaseDate: taskReleaseDate,
                plannedAcceptanceDate: parseExcelDate(row[col('N')]),
                sdNumber: String(row[col('Q')] || '').trim(),
                startDate: taskStartDate,
            };

            const existingTaskId = existingTasksByKey.get(externalKey);
            console.log(`WBS Import Row ${i + 1}: Task "${taskName}" externalKey="${externalKey}" existing=${!!existingTaskId}`);

            try {
                if (existingTaskId) {
                    // Update in place instead of duplicating
                    task = await prisma.task.update({
                        where: { id: existingTaskId },
                        data: taskData,
                    });
                    results.tasksUpdated++;
                    console.log(`WBS Import Row ${i + 1}: Updated existing task id=${task.id}, SAVED stageId=${task.stageId}, epicId=${task.epicId}`);
                } else {
                    task = await prisma.task.create({
                        data: {
                            projectId: actualProjectId,
                            externalKey,
                            ...taskData,
                        }
                    });
                    existingTasksByKey.set(externalKey, task.id);
                    results.tasks++;
                    console.log(`WBS Import Row ${i + 1}: Created task with id ${task.id}, SAVED stageId=${task.stageId}, epicId=${task.epicId}`);
                }
            } catch (taskError: any) {
                console.error(`WBS Import Row ${i + 1}: Failed to upsert task:`, taskError.message);
                continue;
            }

            // Refresh role estimates / assignments for updated tasks
            if (existingTaskId) {
                await prisma.taskRoleEstimate.deleteMany({ where: { taskId: task.id } });
                await prisma.taskAssignment.deleteMany({ where: { taskId: task.id } });
            }

            // 4. Role Estimates
            const estimates: { roleId: string, hours: number }[] = [];

            for (const m of roleMappings) {
                const roleObj = roleByName(m.name);
                if (!roleObj) {
                    if (!loggedMissingRoles.has(m.name)) {
                        console.warn(`WBS Import: Role not found in DB: "${m.name}"`);
                        results.missingRoles.push(m.name);
                        loggedMissingRoles.add(m.name);
                    }
                    continue;
                }

                let days = 0;
                for (const c of m.cols) {
                    const val = getVal(row, c);
                    days += val;
                }
                // Convert days to hours (8 hours per day)
                const hours = days * 8;

                if (hours > 0) {
                    estimates.push({ roleId: roleObj.id, hours: Math.round(hours) });
                }
            }

            // CICD and QA complex logic
            const GI = getVal(row, 'GI'); const GN = getVal(row, 'GN');
            const GJ = getVal(row, 'GJ'); const GK = getVal(row, 'GK');
            const GL = getVal(row, 'GL'); const GM = getVal(row, 'GM');
            const sumG = GJ + GK + GL + GM;

            if (sumG > 0) {
                const cicdRole = roleByName('CICD');
                if (cicdRole) {
                    const cicdDays = ((GJ + GK) / sumG) * (GI + GN) + (GJ + GK);
                    const cicdHours = cicdDays * 8;
                    if (cicdHours > 0) estimates.push({ roleId: cicdRole.id, hours: Math.round(cicdHours) });
                } else if (!loggedMissingRoles.has('CICD')) {
                    console.warn(`WBS Import: Role not found in DB: "CICD"`);
                    results.missingRoles.push('CICD');
                    loggedMissingRoles.add('CICD');
                }

                const qaRole = roleByName('QA');
                if (qaRole) {
                    const qaDays = ((GL + GM) / sumG) * (GI + GN) + (GL + GM);
                    const qaHours = qaDays * 8;
                    if (qaHours > 0) estimates.push({ roleId: qaRole.id, hours: Math.round(qaHours) });
                } else if (!loggedMissingRoles.has('QA')) {
                    console.warn(`WBS Import: Role not found in DB: "QA"`);
                    results.missingRoles.push('QA');
                    loggedMissingRoles.add('QA');
                }
            }

            // Create role estimates and assignments
            for (const est of estimates) {
                try {
                    await prisma.taskRoleEstimate.create({
                        data: {
                            taskId: task.id,
                            roleId: est.roleId,
                            hoursEstimate: est.hours
                        }
                    });
                    results.rolesAssigned++;
                } catch (estError: any) {
                    console.error(`WBS Import: Failed to create role estimate:`, estError.message);
                }

                // 5. Assignments
                const potentialEmps = allEmployees.filter(e => e.roleId === est.roleId && participantMap.has(e.fullName));
                if (potentialEmps.length > 0) {
                    const empVals = potentialEmps.map(e => ({
                        emp: e,
                        val: parseFloat(row[participantMap.get(e.fullName)!]) || 0
                    }));
                    const totalVal = empVals.reduce((sum, ev) => sum + ev.val, 0);

                    if (totalVal > 0) {
                        for (const ev of empVals) {
                            const percent = Math.round((ev.val / totalVal) * 100);
                            if (percent > 0) {
                                try {
                                    await prisma.taskAssignment.create({
                                        data: {
                                            taskId: task.id,
                                            employeeId: ev.emp.id,
                                            roleId: est.roleId,
                                            percentage: percent
                                        }
                                    });
                                } catch (assignError: any) {
                                    console.error(`WBS Import: Failed to create assignment:`, assignError.message);
                                }
                            }
                        }
                    }
                }
            }

            // Ensure project has these roles
            for (const est of estimates) {
                try {
                    const pr = await prisma.projectRole.upsert({
                        where: { projectId_roleId: { projectId: actualProjectId, roleId: est.roleId } },
                        update: {},
                        create: { projectId: actualProjectId, roleId: est.roleId }
                    });
                    if (pr) results.projectRolesCreated++;
                } catch (prError: any) {
                    console.error(`WBS Import: Failed to upsert projectRole:`, prError.message);
                }
            }
        }

        // Create WBS version snapshot from the imported state and make it ACTUAL
        try {
            const createdVersion = await createWbsVersion(actualProjectId, 'import', req.file?.originalname || null);
            await prisma.project.update({
                where: { id: actualProjectId },
                data: { actualVersionId: createdVersion.id },
            });
            results.versionCreated = createdVersion.version;
            console.log(`WBS Import: Version v${createdVersion.version} created and set as actual`);
        } catch (verError: any) {
            console.error('WBS Import: Failed to create version snapshot:', verError.message);
        }

        // Log final summary
        console.log(`WBS Import completed for project ${projectId}:`);
        console.log(`  - Rows processed: ${results.rowsProcessed}`);
        console.log(`  - Rows skipped by SL: ${results.rowsSkippedBySL}`);
        console.log(`  - Stages created: ${results.stages}, reused: ${results.stagesReused}`);
        console.log(`  - Epics created: ${results.epics}, reused: ${results.epicsReused}`);
        console.log(`  - Tasks created: ${results.tasks}, updated: ${results.tasksUpdated}`);
        console.log(`  - Role estimates: ${results.rolesAssigned}`);
        console.log(`  - Project roles: ${results.projectRolesCreated}`);
        if (results.missingRoles.length > 0) {
            console.log(`  - Missing roles: ${results.missingRoles.join(', ')}`);
        }
        await logAction(req, AuditActions.IMPORT_WBS, 'project', actualProjectId, {
            file: req.file?.originalname,
            rowsProcessed: results.rowsProcessed,
            tasksCreated: results.tasks,
            tasksUpdated: results.tasksUpdated,
            stagesCreated: results.stages,
            epicsCreated: results.epics,
            rolesAssigned: results.rolesAssigned,
            versionCreated: (results as any).versionCreated ?? null,
        });

        res.json({ message: 'WBS Import completed', results });
    } catch (error: any) {
        console.error('WBS Import error:', error);
        res.status(500).json({ error: error.message || 'Import failed' });
    }
});

// ==================== УПРАВЛЕНИЕ ПОЛЬЗОВАТЕЛЯМИ (только админ) ====================

const ALLOWED_ROLES = ['ADMIN', 'MP', 'RIP', 'GIP', 'USER'];

// GET /api/admin/users
router.get('/users', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user)) return res.status(403).json({ error: 'Forbidden' });

        const users = await prisma.user.findMany({
            select: {
                id: true,
                login: true,
                role: true,
                isSuperadmin: true,
                canEditProjectList: true,
                canEditEmployeeList: true,
                createdAt: true,
            },
            orderBy: { login: 'asc' },
        });
        res.json(users);
    } catch (error) {
        console.error('List users error:', error);
        res.status(500).json({ error: 'Failed to fetch users' });
    }
});

// POST /api/admin/users { login, password, role }
router.post('/users', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user)) return res.status(403).json({ error: 'Forbidden' });

        const { login, password, role } = req.body;
        if (!login || !password) {
            return res.status(400).json({ error: 'login and password are required' });
        }
        const systemRole = role && ALLOWED_ROLES.includes(role) ? role : 'USER';

        const existing = await prisma.user.findUnique({ where: { login } });
        if (existing) return res.status(409).json({ error: 'Пользователь с таким логином уже существует' });

        const passwordHash = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: {
                login,
                passwordHash,
                role: systemRole as any,
                isSuperadmin: systemRole === 'ADMIN',
            },
            select: {
                id: true, login: true, role: true, isSuperadmin: true,
                canEditProjectList: true, canEditEmployeeList: true, createdAt: true,
            },
        });

        await logAction(req, AuditActions.USER_CREATE, 'user', user.id, { login, role: systemRole });
        res.status(201).json(user);
    } catch (error) {
        console.error('Create user error:', error);
        res.status(500).json({ error: 'Failed to create user' });
    }
});

// PUT /api/admin/users/:id { login?, password?, role? }
router.put('/users/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user)) return res.status(403).json({ error: 'Forbidden' });

        const target = await prisma.user.findUnique({ where: { id: req.params.id } });
        if (!target) return res.status(404).json({ error: 'User not found' });

        const { login, password, role } = req.body;
        const data: any = {};

        if (login !== undefined) data.login = login;
        if (password) data.passwordHash = await bcrypt.hash(password, 10);
        if (role !== undefined) {
            if (!ALLOWED_ROLES.includes(role)) {
                return res.status(400).json({ error: `role must be one of: ${ALLOWED_ROLES.join(', ')}` });
            }
            // Нельзя разжаловать последнего администратора
            if (
                (target.role === 'ADMIN' || target.isSuperadmin) &&
                role !== 'ADMIN'
            ) {
                const adminsCount = await prisma.user.count({
                    where: { OR: [{ role: 'ADMIN' }, { isSuperadmin: true }] },
                });
                if (adminsCount <= 1) {
                    return res.status(400).json({ error: 'Нельзя снять роль с последнего администратора' });
                }
            }
            data.role = role;
            // Синхронизируем флаг совместимости со старой моделью
            data.isSuperadmin = role === 'ADMIN';
        }

        const user = await prisma.user.update({
            where: { id: req.params.id },
            data,
            select: {
                id: true, login: true, role: true, isSuperadmin: true,
                canEditProjectList: true, canEditEmployeeList: true, createdAt: true,
            },
        });

        await logAction(req, AuditActions.USER_UPDATE, 'user', user.id, {
            login: user.login,
            roleChangedTo: role ?? undefined,
            passwordChanged: !!password,
        });
        res.json(user);
    } catch (error) {
        console.error('Update user error:', error);
        res.status(500).json({ error: 'Failed to update user' });
    }
});

// DELETE /api/admin/users/:id
router.delete('/users/:id', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user)) return res.status(403).json({ error: 'Forbidden' });

        if (req.params.id === req.user?.id) {
            return res.status(400).json({ error: 'Нельзя удалить собственную учётную запись' });
        }

        const target = await prisma.user.findUnique({ where: { id: req.params.id } });
        if (!target) return res.status(404).json({ error: 'User not found' });

        // Нельзя удалить последнего администратора
        if (target.role === 'ADMIN' || target.isSuperadmin) {
            const adminsCount = await prisma.user.count({
                where: { OR: [{ role: 'ADMIN' }, { isSuperadmin: true }] },
            });
            if (adminsCount <= 1) {
                return res.status(400).json({ error: 'Нельзя удалить последнего администратора' });
            }
        }

        await prisma.user.delete({ where: { id: req.params.id } });
        await logAction(req, AuditActions.USER_DELETE, 'user', req.params.id, { login: target.login });
        res.status(204).send();
    } catch (error) {
        console.error('Delete user error:', error);
        res.status(500).json({ error: 'Failed to delete user' });
    }
});

// ==================== ЖУРНАЛ ДЕЙСТВИЙ ПОЛЬЗОВАТЕЛЕЙ (только админ) ====================

// GET /api/admin/audit-logs?page=1&limit=50&userId=&action=&entityType=&dateFrom=&dateTo=
router.get('/audit-logs', authMiddleware, async (req: AuthRequest, res: Response) => {
    try {
        if (!isAdmin(req.user)) return res.status(403).json({ error: 'Forbidden' });

        const page = Math.max(1, parseInt(req.query.page as string) || 1);
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit as string) || 50));
        const { userId, action, entityType, entityId, dateFrom, dateTo } = req.query;

        const where: any = {};
        if (userId) where.userId = userId;
        if (action) where.action = action;
        if (entityType) where.entityType = entityType;
        if (entityId) where.entityId = entityId;
        if (dateFrom || dateTo) {
            where.createdAt = {};
            if (dateFrom) where.createdAt.gte = new Date(String(dateFrom));
            if (dateTo) {
                const to = new Date(String(dateTo));
                to.setHours(23, 59, 59, 999);
                where.createdAt.lte = to;
            }
        }

        const [total, logs] = await Promise.all([
            prisma.auditLog.count({ where }),
            prisma.auditLog.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
        ]);

        res.json({ total, page, limit, items: logs });
    } catch (error) {
        console.error('Audit logs error:', error);
        res.status(500).json({ error: 'Failed to fetch audit logs' });
    }
});

export default router;
