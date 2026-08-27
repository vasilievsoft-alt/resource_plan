import prisma from '../db';

export type WbsSnapshot = {
    createdAt: string;
    stages: { id: string; name: string; erpName: string | null; startDate: string | null; endDate: string | null }[];
    epics: { id: string; name: string; kaitenId: string | null }[];
    tasks: {
        id: string;
        externalKey: string | null;
        stageId: string | null;
        epicId: string | null;
        subProject: string | null;
        result: string;
        workVolume: string | null;
        value: string | null;
        externalLink: string | null;
        priority: number;
        statusPercent: number;
        complexityGlobal: number;
        startDate: string;
        releaseDate: string;
        plannedAcceptanceDate: string | null;
        estimatedCost: number | null;
        sdNumber: string | null;
        roleDetails: {
            roleId: string;
            hoursEstimate: number;
            complexity: number;
            description: string | null;
            milestoneDate: string | null;
        }[];
        assignments: {
            employeeId: string;
            roleId: string;
            percentage: number;
        }[];
    }[];
};

export const buildWbsSnapshot = async (projectId: string): Promise<WbsSnapshot> => {
    const [stages, epics, tasks] = await Promise.all([
        prisma.stage.findMany({ where: { projectId }, orderBy: { createdAt: 'asc' } }),
        prisma.epic.findMany({ where: { projectId }, orderBy: { createdAt: 'asc' } }),
        prisma.task.findMany({
            where: { projectId },
            include: { roleDetails: true, assignments: true },
            orderBy: { createdAt: 'asc' },
        }),
    ]);

    return {
        createdAt: new Date().toISOString(),
        stages: stages.map(s => ({
            id: s.id,
            name: s.name,
            erpName: s.erpName ?? null,
            startDate: s.startDate ? s.startDate.toISOString() : null,
            endDate: s.endDate ? s.endDate.toISOString() : null,
        })),
        epics: epics.map(e => ({ id: e.id, name: e.name, kaitenId: e.kaitenId ?? null })),
        tasks: tasks.map(t => ({
            id: t.id,
            externalKey: t.externalKey ?? null,
            stageId: t.stageId ?? null,
            epicId: t.epicId ?? null,
            subProject: t.subProject ?? null,
            result: t.result,
            workVolume: t.workVolume ?? null,
            value: t.value ?? null,
            externalLink: t.externalLink ?? null,
            priority: t.priority,
            statusPercent: t.statusPercent,
            complexityGlobal: t.complexityGlobal,
            startDate: t.startDate.toISOString(),
            releaseDate: t.releaseDate.toISOString(),
            plannedAcceptanceDate: t.plannedAcceptanceDate ? t.plannedAcceptanceDate.toISOString() : null,
            estimatedCost: t.estimatedCost ?? null,
            sdNumber: t.sdNumber ?? null,
            roleDetails: t.roleDetails.map(rd => ({
                roleId: rd.roleId,
                hoursEstimate: rd.hoursEstimate,
                complexity: rd.complexity,
                description: rd.description ?? null,
                milestoneDate: rd.milestoneDate ? rd.milestoneDate.toISOString() : null,
            })),
            assignments: t.assignments.map(a => ({
                employeeId: a.employeeId,
                roleId: a.roleId,
                percentage: a.percentage,
            })),
        })),
    };
};

// Creates a version record with the next sequential number for the project
export const createWbsVersion = async (
    projectId: string,
    source: 'manual' | 'import',
    label?: string | null
) => {
    const last = await prisma.wbsVersion.findFirst({
        where: { projectId },
        orderBy: { version: 'desc' },
        select: { version: true },
    });
    const nextVersion = (last?.version ?? 0) + 1;

    const snapshot = await buildWbsSnapshot(projectId);

    return prisma.wbsVersion.create({
        data: {
            projectId,
            version: nextVersion,
            source,
            label: label || null,
            data: snapshot as any,
        },
        select: { id: true, version: true, label: true, source: true, createdAt: true },
    });
};

// Replaces live WBS content of the project with the given snapshot.
// Stage/epic references are re-linked by name so that restoring works even if
// entities were recreated after the snapshot was taken.
const applySnapshotToTasks = async (
    tx: any,
    projectId: string,
    snapshot: WbsSnapshot
): Promise<number> => {
    const [currentStages, currentEpics] = await Promise.all([
        tx.stage.findMany({ where: { projectId } }),
        tx.epic.findMany({ where: { projectId } }),
    ]);

    const stageByIdName = new Map<string, string>(snapshot.stages.map((s: WbsSnapshot['stages'][number]) => [s.id, s.name.trim().toLowerCase()]));
    const epicByIdName = new Map<string, string>(snapshot.epics.map((e: WbsSnapshot['epics'][number]) => [e.id, e.name.trim().toLowerCase()]));

    const stageByName = new Map(currentStages.map((s: any) => [s.name.trim().toLowerCase(), s.id]));
    const epicByName = new Map(currentEpics.map((e: any) => [e.name.trim().toLowerCase(), e.id]));

    // Live tasks always mirror the ACTUAL version -> full replace
    await tx.task.deleteMany({ where: { projectId } });

    let count = 0;
    for (const t of snapshot.tasks) {
        const stageName = t.stageId ? stageByIdName.get(t.stageId) : undefined;
        const epicName = t.epicId ? epicByIdName.get(t.epicId) : undefined;

        await tx.task.create({
            data: {
                projectId,
                externalKey: t.externalKey ?? undefined,
                stageId: (stageName && stageByName.get(stageName)) || undefined,
                epicId: (epicName && epicByName.get(epicName)) || undefined,
                subProject: t.subProject,
                result: t.result,
                workVolume: t.workVolume,
                value: t.value,
                externalLink: t.externalLink,
                priority: t.priority,
                statusPercent: t.statusPercent,
                complexityGlobal: t.complexityGlobal,
                startDate: new Date(t.startDate),
                releaseDate: new Date(t.releaseDate),
                plannedAcceptanceDate: t.plannedAcceptanceDate ? new Date(t.plannedAcceptanceDate) : null,
                estimatedCost: t.estimatedCost,
                sdNumber: t.sdNumber,
                roleDetails: t.roleDetails.length > 0 ? {
                    create: t.roleDetails.map(rd => ({
                        roleId: rd.roleId,
                        hoursEstimate: rd.hoursEstimate,
                        complexity: rd.complexity,
                        description: rd.description,
                        milestoneDate: rd.milestoneDate ? new Date(rd.milestoneDate) : null,
                    })),
                } : undefined,
                assignments: t.assignments.length > 0 ? {
                    create: t.assignments.map(a => ({
                        employeeId: a.employeeId,
                        roleId: a.roleId,
                        percentage: a.percentage,
                    })),
                } : undefined,
            },
        });
        count++;
    }
    return count;
};

// Makes the given version the ACTUAL one for the project.
// The actual version does not have to be the latest. Its content replaces
// the current live tasks (and therefore employee load calculations).
export const setActualWbsVersion = async (versionRecordId: string) => {
    const record = await prisma.wbsVersion.findUnique({ where: { id: versionRecordId } });
    if (!record) throw new Error('Version not found');

    const appliedTasks = await prisma.$transaction(async (tx) => {
        const count = await applySnapshotToTasks(tx, record.projectId, record.data as unknown as WbsSnapshot);
        await tx.project.update({
            where: { id: record.projectId },
            data: { actualVersionId: record.id },
        });
        return count;
    });

    return { version: record.version, appliedTasks };
};
