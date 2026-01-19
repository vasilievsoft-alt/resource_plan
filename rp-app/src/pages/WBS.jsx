import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useData } from '../context/DataContext';
import { epicsApi } from '../api/client';
import { Plus, Edit2, LayoutList, Calendar as CalendarIcon, ChevronDown, ChevronRight, X, Trash2, ExternalLink, Settings2, ArrowUp, ArrowDown, ChevronLeft, Search, Filter, BarChart2 } from 'lucide-react';
import { addDays } from 'date-fns';

import { Gantt, ViewMode } from 'gantt-task-react';
import "gantt-task-react/dist/index.css";

// --- Role Section Component ---
const RoleSection = ({ roleId, roleName, color, isExpanded, onHeaderClick, effort, complexity, date, description, assignments, employees, onAddAssignment, onUpdateAssignment, onRemoveAssignment, onEffortChange, onComplexityChange, onDateChange, onDescriptionChange }) => {
    return (
        <div style={{ border: `1px solid ${color}33`, borderRadius: '8px', marginBottom: '0.75rem', overflow: 'hidden', background: 'rgba(255,255,255,0.02)' }}>
            <div
                onClick={(e) => {
                    onHeaderClick(e, roleId);
                }}
                style={{ padding: '0.75rem 1rem', background: isExpanded ? `${color}15` : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer', userSelect: 'none' }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <span style={{ fontWeight: '600', color: isExpanded ? color : 'var(--text-secondary)' }}>{roleName}</span>
                </div>
                {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
            </div>
            {isExpanded && (
                <div style={{ padding: '1rem', borderTop: `1px solid ${color}22` }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Труд (ч)</label>
                            <input type="number" style={{ width: '100%' }} value={effort} onChange={e => onEffortChange(e.target.value)} />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Сложность</label>
                            <select style={{ width: '100%' }} value={complexity} onChange={e => onComplexityChange(e.target.value)}>
                                {[1, 2, 3, 4].map(v => <option key={v} value={v}>{v}</option>)}
                            </select>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Конт. точка</label>
                            <input type="date" style={{ width: '100%' }} value={date || ''} onChange={e => onDateChange(e.target.value)} />
                        </div>
                        <div style={{ gridColumn: 'span 3', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            <label style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Суть работ</label>
                            <textarea style={{ width: '100%', minHeight: '60px', resize: 'vertical', padding: '0.5rem', fontFamily: 'inherit' }} value={description || ''} onChange={e => onDescriptionChange(e.target.value)} rows={3} />
                        </div>
                    </div>

                    {/* Assignments */}
                    <div style={{ marginTop: '1rem', borderTop: '1px dashed var(--border-color)', paddingTop: '0.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                            <small style={{ color: 'var(--text-secondary)' }}>Назначенные сотрудники</small>
                            <button type="button" onClick={() => onAddAssignment(roleId)} style={{ background: 'none', border: 'none', color: color, cursor: 'pointer', fontSize: '0.8rem' }}>+ Добавить</button>
                        </div>
                        {assignments.map((assign, idx) => (
                            <div key={assign.globalIdx || idx} style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
                                <select
                                    style={{ flex: 1, fontSize: '0.8rem' }}
                                    value={assign.employeeId}
                                    onChange={e => onUpdateAssignment(assign.globalIdx, 'employeeId', e.target.value)}
                                >
                                    <option value="">Выберите сотрудника</option>
                                    {employees.map(e => <option key={e.id} value={e.id}>{e.fullName || e.name}</option>)}
                                </select>
                                <input
                                    type="number"
                                    style={{ width: '60px', fontSize: '0.8rem' }}
                                    value={assign.percentage}
                                    onChange={e => onUpdateAssignment(assign.globalIdx, 'percentage', parseInt(e.target.value))}
                                    min="0" max="100"
                                />
                                <span style={{ fontSize: '0.8rem', display: 'flex', alignItems: 'center' }}>%</span>
                                <button type="button" onClick={() => onRemoveAssignment(assign.globalIdx)} style={{ border: 'none', background: 'none', color: 'var(--accent-danger)', cursor: 'pointer' }}><Trash2 size={14} /></button>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

// Color palette for roles
const ROLE_COLORS = [
    '#a78bfa', '#f59e0b', '#ec4899', '#10b981', '#64748b', '#3b82f6',
    '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#84cc16', '#6366f1'
];

const WBS = () => {
    const { projects, tasks, addTask, updateTask, deleteTask, employees, roles, loadProjectTasks, useApi } = useData();
    const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id);
    const [viewMode, setViewMode] = useState('TABLE');
    const [ganttViewMode, setGanttViewMode] = useState(ViewMode.Month);
    const [isEditing, setIsEditing] = useState(false);
    const [currentTask, setCurrentTask] = useState(null);
    const [expandedGroups, setExpandedGroups] = useState({});

    // Epics State
    const [epics, setEpics] = useState([]);
    const [isManagingEpics, setIsManagingEpics] = useState(false);
    const [editingEpic, setEditingEpic] = useState(null); // { id, name, kaitenId }
    const [newEpic, setNewEpic] = useState({ name: '', kaitenId: '' });
    const [showDashboard, setShowDashboard] = useState(false);

    // --- Table Configuration ---
    const selectedProject = projects.find(p => p.id === selectedProjectId);
    const projectTasks = tasks.filter(t => t.projectId === selectedProjectId);

    // Get project roles (roles assigned to this project)
    const projectRoles = useMemo(() => {
        if (!selectedProject?.projectRoles) return [];
        return selectedProject.projectRoles.map((pr, idx) => ({
            id: pr.roleId || pr.role?.id,
            name: pr.role?.name || 'Unknown Role',
            color: ROLE_COLORS[idx % ROLE_COLORS.length]
        }));
    }, [selectedProject]);

    // Get project stages
    const projectStages = useMemo(() => {
        if (!selectedProject?.stages) return [];
        return selectedProject.stages;
    }, [selectedProject]);

    // --- Dynamic Column Logic ---
    const baseColumns = useMemo(() => [
        { id: 'stage', label: 'Этап', visible: true, width: '100px' },
        { id: 'sdNumber', label: 'SD', visible: true, width: '80px' },
        { id: 'subProject', label: 'Система', visible: true, width: '100px' },
        { id: 'epic', label: 'Эпик', visible: true, width: '120px' },
        { id: 'result', label: 'Результат / Задача', visible: true, width: '250px' },
        { id: 'complexity', label: 'Сложн.', visible: true, width: '70px' },
        { id: 'status', label: 'Статус', visible: true, width: '80px' },
    ], []);

    const trailingColumns = useMemo(() => [
        { id: 'hours', label: 'Total (ч)', visible: true, width: '80px' },
        { id: 'cost', label: 'Стоимость (₽)', visible: true, width: '110px' },
        { id: 'acceptance', label: 'Приемка', visible: true, width: '90px' },
    ], []);

    const [columns, setColumns] = useState([]);
    const [showColumnSettings, setShowColumnSettings] = useState(false);

    // Update columns when project roles change
    useEffect(() => {
        const roleCols = projectRoles.map(role => ({
            id: `role_${role.id}`,
            label: role.name,
            visible: false,
            width: '90px',
            isRole: true,
            roleId: role.id
        }));

        setColumns(prev => {
            // If prev is empty, just combine everything
            if (prev.length === 0) return [...baseColumns, ...roleCols, ...trailingColumns];

            // If we have prev, we want to maintain visibility and order of existing columns,
            // but add new roles or remove old ones.
            const newOrder = [];
            const existingIds = new Set(prev.map(c => c.id));
            const baseIds = new Set(baseColumns.map(b => b.id));
            const trailingIds = new Set(trailingColumns.map(t => t.id));
            const roleIds = new Set(roleCols.map(r => r.id));

            // Start with previous order, keep only those that still exist
            prev.forEach(col => {
                if (baseIds.has(col.id) || trailingIds.has(col.id) || roleIds.has(col.id)) {
                    newOrder.push(col);
                }
            });

            // Add any new roles that weren't there before
            roleCols.forEach(rc => {
                if (!existingIds.has(rc.id)) {
                    // Insert before trailing columns if possible
                    const trailingIdx = newOrder.findIndex(c => trailingIds.has(c.id));
                    if (trailingIdx !== -1) {
                        newOrder.splice(trailingIdx, 0, rc);
                    } else {
                        newOrder.push(rc);
                    }
                }
            });

            return newOrder;
        });
    }, [projectRoles, baseColumns, trailingColumns]);

    // Filtering & Sorting State
    const [filters, setFilters] = useState({}); // { colId: string }
    const [sort, setSort] = useState({ colId: 'stage', direction: 'asc' }); // { colId, direction: 'asc'|'desc' }

    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const pageSize = 15;

    // Initial Load
    useEffect(() => {
        if (selectedProjectId) {
            if (useApi) {
                loadProjectTasks(selectedProjectId);
                epicsApi.getAll(selectedProjectId).then(setEpics).catch(console.error);
            }
        }
    }, [selectedProjectId, useApi, loadProjectTasks]);

    // --- Form State ---
    const initialFormState = useMemo(() => ({
        projectId: selectedProjectId,
        stageId: projectStages[0]?.id || '',
        system: '',
        epicId: '',
        value: '',
        externalLink: '',
        result: '',
        complexity: 1,
        roleEstimates: {}, // { roleId: { hours, complexity, description, milestoneDate } }
        dates: {
            start: new Date().toISOString().split('T')[0],
            release: addDays(new Date(), 7).toISOString().split('T')[0]
        },
        priority: 5,
        status: 0,
        assignments: [], // [{ employeeId, roleId, percentage }]
        workVolume: '',
        subProject: '',
        plannedAcceptanceDate: '',
        sdNumber: ''
    }), [selectedProjectId, projectStages]);

    const [formData, setFormData] = useState(initialFormState);

    // --- Handlers ---
    const toggleGroup = useCallback((groupId) => {
        setExpandedGroups(prev => ({ ...prev, [groupId]: !prev[groupId] }));
    }, []);

    const startEdit = (task) => {
        setCurrentTask(task);
        const transformed = transformApiToFormData(task);
        setFormData(transformed);
        setExpandedGroups({});
        setIsEditing(true);
    };

    const startNew = () => {
        setCurrentTask(null);
        setFormData({ ...initialFormState, projectId: selectedProjectId, stageId: projectStages[0]?.id || '' });
        setExpandedGroups({});
        setIsEditing(true);
    };

    // --- Epics Management ---
    const handleAddEpic = async () => {
        if (!newEpic.name) return;
        try {
            const created = await epicsApi.create({ projectId: selectedProjectId, ...newEpic });
            setEpics([...epics, created]);
            setNewEpic({ name: '', kaitenId: '' });
        } catch (error) {
            console.error('Failed to create epic', error);
        }
    };

    const handleUpdateEpic = async () => {
        if (!editingEpic || !editingEpic.name) return;
        try {
            const updated = await epicsApi.update(editingEpic.id, {
                name: editingEpic.name,
                kaitenId: editingEpic.kaitenId
            });
            setEpics(epics.map(e => e.id === updated.id ? updated : e));
            setEditingEpic(null);
        } catch (error) {
            console.error('Failed to update epic', error);
        }
    };

    const handleDeleteEpic = async (id) => {
        if (!confirm('Удалить эпик?')) return;
        try {
            await epicsApi.delete(id);
            setEpics(epics.filter(e => e.id !== id));
        } catch (error) {
            console.error('Failed to delete epic', error);
        }
    };

    // --- Column Management ---
    const toggleColumnVisibility = (id) => {
        setColumns(prev => prev.map(col => col.id === id ? { ...col, visible: !col.visible } : col));
    };

    const moveColumn = (index, direction) => {
        const newCols = [...columns];
        const newIndex = index + direction;
        if (newIndex < 0 || newIndex >= newCols.length) return;
        [newCols[index], newCols[newIndex]] = [newCols[newIndex], newCols[index]];
        setColumns(newCols);
    };

    // --- Filtering, Sorting, Pagination Logic ---
    const processedTasks = useMemo(() => {
        let result = [...projectTasks];

        // Apply Filters
        Object.keys(filters).forEach(colId => {
            const val = filters[colId].toLowerCase();
            if (!val) return;

            result = result.filter(task => {
                switch (colId) {
                    case 'stage': return (task.stage?.name || "").toLowerCase().includes(val);
                    case 'sdNumber': return (task.sdNumber || "").toLowerCase().includes(val);
                    case 'subProject': return (task.subProject || "").toLowerCase().includes(val);
                    case 'epic': return (epics.find(e => e.id === task.epicId)?.name || "").toLowerCase().includes(val);
                    case 'result': return (task.result || "").toLowerCase().includes(val) || (task.workVolume || "").toLowerCase().includes(val);
                    case 'complexity': return String(task.complexityGlobal || "").includes(val);
                    case 'status': return String(task.statusPercent || "").includes(val);
                    case 'hours':
                        const total = (task.roleDetails || []).reduce((a, b) => a + (b.hoursEstimate || 0), 0);
                        return String(total).includes(val);
                    case 'cost': return String(task.estimatedCost || "").includes(val);
                    case 'acceptance': return (task.plannedAcceptanceDate ? new Date(task.plannedAcceptanceDate).toLocaleDateString() : "").includes(val);
                    default:
                        if (colId.startsWith('role_')) {
                            const rId = colId.replace('role_', '');
                            const est = task.roleDetails?.find(rd => rd.roleId === rId);
                            return String(est?.hoursEstimate || 0).includes(val);
                        }
                        return true;
                }
            });
        });

        // Apply Sort
        if (sort.colId) {
            result.sort((a, b) => {
                let valA, valB;
                if (sort.colId.startsWith('role_')) {
                    const rId = sort.colId.replace('role_', '');
                    valA = a.roleDetails?.find(rd => rd.roleId === rId)?.hoursEstimate || 0;
                    valB = b.roleDetails?.find(rd => rd.roleId === rId)?.hoursEstimate || 0;
                } else {
                    switch (sort.colId) {
                        case 'stage': valA = a.stage?.name || ""; valB = b.stage?.name || ""; break;
                        case 'sdNumber': valA = a.sdNumber || ""; valB = b.sdNumber || ""; break;
                        case 'subProject': valA = a.subProject || ""; valB = b.subProject || ""; break;
                        case 'epic': valA = epics.find(e => e.id === a.epicId)?.name || ""; valB = epics.find(e => e.id === b.epicId)?.name || ""; break;
                        case 'result': valA = a.result || ""; valB = b.result || ""; break;
                        case 'complexity': valA = a.complexityGlobal || 0; valB = b.complexityGlobal || 0; break;
                        case 'status': valA = a.statusPercent || 0; valB = b.statusPercent || 0; break;
                        case 'hours':
                            valA = (a.roleDetails || []).reduce((acc, r) => acc + (r.hoursEstimate || 0), 0);
                            valB = (b.roleDetails || []).reduce((acc, r) => acc + (r.hoursEstimate || 0), 0);
                            break;
                        case 'cost': valA = a.estimatedCost || 0; valB = b.estimatedCost || 0; break;
                        case 'acceptance': valA = a.plannedAcceptanceDate || ""; valB = b.plannedAcceptanceDate || ""; break;
                        default: valA = 0; valB = 0;
                    }
                }
                if (valA < valB) return sort.direction === 'asc' ? -1 : 1;
                if (valA > valB) return sort.direction === 'asc' ? 1 : -1;
                return 0;
            });
        }

        return result;
    }, [projectTasks, filters, sort, epics]);

    // --- Gantt Data ---
    const ganttTasks = useMemo(() => {
        return processedTasks
            .filter(t => t.startDate && t.releaseDate)
            .map(t => ({
                start: new Date(t.startDate),
                end: new Date(t.releaseDate),
                name: t.result || 'Unnamed Task',
                id: t.id,
                type: 'task',
                progress: t.statusPercent || 0,
                isDisabled: false,
                styles: { progressColor: 'var(--accent-primary)', progressSelectedColor: 'var(--accent-primary)' }
            }));
    }, [processedTasks]);

    const paginatedTasks = useMemo(() => {
        const start = (currentPage - 1) * pageSize;
        return processedTasks.slice(start, start + pageSize);
    }, [processedTasks, currentPage]);

    const totalPages = Math.ceil(processedTasks.length / pageSize);

    // --- Summaries ---
    const summaries = useMemo(() => {
        const roleTotals = {}; // { roleId: hours }
        const empTotals = {}; // { empId: { name, hours } }

        processedTasks.forEach(task => {
            (task.roleDetails || []).forEach(rd => {
                roleTotals[rd.roleId] = (roleTotals[rd.roleId] || 0) + (rd.hoursEstimate || 0);
            });
            (task.assignments || []).forEach(as => {
                const rd = task.roleDetails?.find(r => r.roleId === as.roleId);
                if (rd) {
                    const empLoad = (rd.hoursEstimate || 0) * (as.percentage / 100);
                    if (!empTotals[as.employeeId]) {
                        const emp = employees.find(e => e.id === as.employeeId);
                        empTotals[as.employeeId] = { name: emp?.fullName || emp?.name || 'Unknown', hours: 0 };
                    }
                    empTotals[as.employeeId].hours += empLoad;
                }
            });
        });

        return { roleTotals, empTotals };
    }, [processedTasks, employees]);

    // --- Data Transformers ---
    const transformFormDataToApi = (data) => {
        const roleDetails = [];
        Object.entries(data.roleEstimates).forEach(([roleId, estimate]) => {
            if (estimate.hours > 0 || estimate.description) {
                roleDetails.push({
                    roleId,
                    hoursEstimate: estimate.hours || 0,
                    complexity: estimate.complexity || 1,
                    description: estimate.description || '',
                    milestoneDate: estimate.milestoneDate || null,
                });
            }
        });

        return {
            projectId: data.projectId,
            stageId: data.stageId ? data.stageId : null,
            system: data.system || null,
            epicId: data.epicId ? data.epicId : null,
            value: data.value || null,
            externalLink: data.externalLink || null,
            result: data.result,
            priority: data.priority,
            statusPercent: data.status,
            complexityGlobal: data.complexity,
            startDate: data.dates.start,
            releaseDate: data.dates.release,
            roleDetails: roleDetails.length > 0 ? roleDetails : undefined,
            assignments: data.assignments && data.assignments.length > 0 ? data.assignments.map(a => ({
                employeeId: a.employeeId,
                roleId: a.roleId,
                percentage: a.percentage
            })) : undefined,
            workVolume: data.workVolume || null,
            subProject: data.subProject || null,
            plannedAcceptanceDate: data.plannedAcceptanceDate || null,
            sdNumber: data.sdNumber || null,
        };
    };

    const transformApiToFormData = (apiTask) => {
        const roleEstimates = {};

        if (apiTask.roleDetails && Array.isArray(apiTask.roleDetails)) {
            apiTask.roleDetails.forEach(detail => {
                roleEstimates[detail.roleId] = {
                    hours: detail.hoursEstimate || 0,
                    complexity: detail.complexity || 1,
                    description: detail.description || '',
                    milestoneDate: detail.milestoneDate ? new Date(detail.milestoneDate).toISOString().split('T')[0] : ''
                };
            });
        }

        const formatDate = (dateStr) => dateStr ? new Date(dateStr).toISOString().split('T')[0] : '';

        let assignments = [];
        if (apiTask.assignments) {
            assignments = apiTask.assignments.map((a, idx) => ({
                employeeId: a.employeeId,
                roleId: a.roleId,
                percentage: a.percentage,
                globalIdx: idx
            }));
        }

        return {
            id: apiTask.id,
            projectId: apiTask.projectId,
            stageId: apiTask.stageId || apiTask.stage?.id || '',
            system: apiTask.system || '',
            epicId: apiTask.epicId || apiTask.epic?.id || '',
            value: apiTask.value || '',
            externalLink: apiTask.externalLink || '',
            result: apiTask.result,
            complexity: apiTask.complexityGlobal || 1,
            roleEstimates,
            dates: {
                start: formatDate(apiTask.startDate),
                release: formatDate(apiTask.releaseDate),
            },
            priority: apiTask.priority || 5,
            status: apiTask.statusPercent || 0,
            assignments,
            workVolume: apiTask.workVolume || '',
            subProject: apiTask.subProject || '',
            plannedAcceptanceDate: formatDate(apiTask.plannedAcceptanceDate),
            sdNumber: apiTask.sdNumber || ''
        };
    };

    const handleSubmit = async (e) => {
        if (e) e.preventDefault();
        const apiData = transformFormDataToApi(formData);
        try {
            if (currentTask) {
                await updateTask({ ...apiData, id: currentTask.id });
            } else {
                await addTask(apiData);
            }
            setIsEditing(false);
        } catch (err) {
            alert('Ошибка сохранения: ' + err.message);
        }
    };

    const handleDeleteTask = async (taskId) => {
        if (!confirm('Удалить задачу?')) return;
        try {
            await deleteTask(taskId, selectedProjectId);
        } catch (err) {
            alert('Ошибка удаления: ' + err.message);
        }
    };

    // --- Assignments Logic ---
    const addAssignment = useCallback((roleId) => {
        setFormData(prev => {
            const newAssignment = { employeeId: '', roleId, percentage: 100, globalIdx: prev.assignments.length };
            return {
                ...prev,
                assignments: [...prev.assignments, newAssignment]
            };
        });
    }, []);

    const updateAssignment = useCallback((index, field, value) => {
        setFormData(prev => {
            const newAssignments = [...prev.assignments];
            newAssignments[index] = { ...newAssignments[index], [field]: value };
            return { ...prev, assignments: newAssignments };
        });
    }, []);

    const removeAssignment = useCallback((index) => {
        setFormData(prev => ({
            ...prev,
            assignments: prev.assignments.filter((_, i) => i !== index)
        }));
    }, []);

    // --- Role Estimate Handlers ---
    const updateRoleEstimate = useCallback((roleId, field, value) => {
        setFormData(prev => ({
            ...prev,
            roleEstimates: {
                ...prev.roleEstimates,
                [roleId]: {
                    ...(prev.roleEstimates[roleId] || { hours: 0, complexity: 1, description: '', milestoneDate: '' }),
                    [field]: value
                }
            }
        }));
    }, []);

    const handleHeaderClick = useCallback((e, id) => {
        e.preventDefault();
        e.stopPropagation();
        toggleGroup(id);
    }, [toggleGroup]);

    // Filter assignments by role
    const getAssignmentsForRole = useCallback((roleId) => {
        return formData.assignments.filter(a => a.roleId === roleId);
    }, [formData.assignments]);

    // Get role estimate data
    const getRoleEstimate = useCallback((roleId) => {
        return formData.roleEstimates[roleId] || { hours: 0, complexity: 1, description: '', milestoneDate: '' };
    }, [formData.roleEstimates]);

    // --- Helpers ---
    const getStageName = (stageId) => {
        const stage = projectStages.find(s => s.id === stageId);
        return stage?.name || '-';
    };

    const getEpicName = (epicId) => {
        return epics.find(e => e.id === epicId)?.name || '-';
    };

    // --- Render ---
    return (
        <div style={{ paddingBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <h1>WBS Проекта</h1>
                    <select value={selectedProjectId} onChange={e => setSelectedProjectId(e.target.value)} style={{ fontSize: '1.2rem', padding: '0.5rem', fontWeight: 'bold' }}>
                        {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </div>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <div style={{ display: 'flex', background: 'var(--bg-tertiary)', borderRadius: '8px', padding: '0.25rem' }}>
                        <button className={`btn ${viewMode === 'TABLE' ? 'btn-primary' : ''}`} style={{ background: viewMode === 'TABLE' ? undefined : 'transparent', boxShadow: 'none' }} onClick={() => setViewMode('TABLE')}><LayoutList size={18} /></button>
                        <button className={`btn ${viewMode === 'GANTT' ? 'btn-primary' : ''}`} style={{ background: viewMode === 'GANTT' ? undefined : 'transparent', boxShadow: 'none' }} onClick={() => setViewMode('GANTT')}><CalendarIcon size={18} /></button>
                    </div>
                    <button className="btn btn-secondary" onClick={() => setShowDashboard(true)}>
                        <BarChart2 size={18} style={{ marginRight: '0.5rem' }} /> Дашборд
                    </button>
                    <button className="btn btn-secondary" onClick={() => setIsManagingEpics(true)}>Эпики</button>
                    <button className="btn btn-primary" onClick={startNew}><Plus size={18} style={{ marginRight: '0.5rem' }} /> Задача</button>
                </div>
            </div>

            {/* Project Info */}
            <div style={{ marginBottom: '1rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Этапы: </span>
                {projectStages.map(s => <span key={s.id} className="badge badge-purple">{s.name}</span>)}
                <span style={{ color: 'var(--text-secondary)', marginLeft: '1rem' }}>Роли: </span>
                {projectRoles.map(r => <span key={r.id} className="badge" style={{ background: r.color + '33', color: r.color }}>{r.name}</span>)}
            </div>

            {/* Epics Modal */}
            {isManagingEpics && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
                    <div className="card" style={{ width: '100%', maxWidth: '600px', border: '1px solid var(--accent-primary)', position: 'relative', maxHeight: '90vh', overflowY: 'auto' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', alignItems: 'center' }}>
                            <h3 style={{ margin: 0 }}>Управление Эпиками</h3>
                            <button onClick={() => { setIsManagingEpics(false); setEditingEpic(null); }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={24} /></button>
                        </div>

                        <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px', marginBottom: '1.5rem' }}>
                            <h4 style={{ marginTop: 0, marginBottom: '0.75rem', fontSize: '0.9rem' }}>{editingEpic ? 'Редактировать эпик' : 'Добавить новый эпик'}</h4>
                            <div style={{ display: 'flex', gap: '0.75rem', flexDirection: 'column' }}>
                                <div style={{ display: 'flex', gap: '0.75rem' }}>
                                    <input placeholder="Название эпика" value={editingEpic ? editingEpic.name : newEpic.name} onChange={e => editingEpic ? setEditingEpic({ ...editingEpic, name: e.target.value }) : setNewEpic({ ...newEpic, name: e.target.value })} style={{ flex: 1 }} />
                                    <input placeholder="Kaiten ID" value={editingEpic ? editingEpic.kaitenId || '' : newEpic.kaitenId || ''} onChange={e => editingEpic ? setEditingEpic({ ...editingEpic, kaitenId: e.target.value }) : setNewEpic({ ...newEpic, kaitenId: e.target.value })} style={{ width: '120px' }} />
                                </div>
                                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
                                    {editingEpic && <button className="btn btn-secondary" onClick={() => setEditingEpic(null)}>Отмена</button>}
                                    <button className="btn btn-primary" onClick={editingEpic ? handleUpdateEpic : handleAddEpic}>
                                        {editingEpic ? 'Сохранить изменения' : 'Добавить'}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                            <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                                {epics.map(epic => (
                                    <li key={epic.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem', borderBottom: '1px solid var(--border-color)', gap: '1rem' }}>
                                        <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
                                            <span style={{ fontWeight: '600' }}>{epic.name}</span>
                                            {epic.kaitenId && <small style={{ color: 'var(--text-secondary)' }}>Kaiten: {epic.kaitenId}</small>}
                                        </div>
                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                            <button onClick={() => setEditingEpic(epic)} style={{ color: 'var(--accent-primary)', background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}><Edit2 size={16} /></button>
                                            <button onClick={() => handleDeleteEpic(epic.id)} style={{ color: 'var(--accent-danger)', background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }}><Trash2 size={16} /></button>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            )}

            {/* Column Settings Modal */}
            {showColumnSettings && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1500, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div className="card" style={{ width: '350px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                            <h3>Настройка колонок</h3>
                            <button onClick={() => setShowColumnSettings(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '60vh', overflowY: 'auto', paddingRight: '0.5rem' }}>
                            {columns.map((col, idx) => (
                                <div key={col.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.5rem', background: 'var(--bg-secondary)', borderRadius: '4px' }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                        <input type="checkbox" checked={col.visible} onChange={() => toggleColumnVisibility(col.id)} />
                                        <span>{col.label}</span>
                                    </div>
                                    <div style={{ display: 'flex', gap: '0.25rem' }}>
                                        <button disabled={idx === 0} onClick={() => moveColumn(idx, -1)} style={{ padding: '2px', opacity: idx === 0 ? 0.3 : 1 }}>↑</button>
                                        <button disabled={idx === columns.length - 1} onClick={() => moveColumn(idx, 1)} style={{ padding: '2px', opacity: idx === columns.length - 1 ? 0.3 : 1 }}>↓</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                        <button className="btn btn-primary" style={{ width: '100%', marginTop: '1rem' }} onClick={() => setShowColumnSettings(false)}>Закрыть</button>
                    </div>
                </div>
            )}

            {/* Dashboard Modal */}
            {showDashboard && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(8px)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
                    <div className="card" style={{ width: '100%', maxWidth: '900px', border: '1px solid var(--accent-primary)', maxHeight: '90vh', overflowY: 'auto' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem', alignItems: 'center' }}>
                            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}><BarChart2 size={24} /> Дашборд Проекта</h3>
                            <button onClick={() => setShowDashboard(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={24} /></button>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
                            <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px' }}>
                                <h4 style={{ margin: '0 0 1rem 0', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Settings2 size={16} /> По ролям (ч)</h4>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '0.75rem' }}>
                                    {projectRoles.map(role => (
                                        <div key={role.id} style={{ padding: '0.5rem', borderLeft: `3px solid ${role.color}`, background: 'var(--bg-primary)', borderRadius: '4px' }}>
                                            <div style={{ fontSize: '0.75rem', opacity: 0.8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{role.name}</div>
                                            <div style={{ fontWeight: 'bold' }}>{Math.round(summaries.roleTotals[role.id] || 0)} <small>ч</small></div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                            <div style={{ background: 'var(--bg-secondary)', padding: '1rem', borderRadius: '8px' }}>
                                <h4 style={{ margin: '0 0 1rem 0', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><LayoutList size={16} /> По сотрудникам (ч)</h4>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: '0.75rem' }}>
                                    {Object.entries(summaries.empTotals).map(([empId, data]) => (
                                        <div key={empId} style={{ padding: '0.5rem', background: 'var(--bg-primary)', borderRadius: '4px' }}>
                                            <div style={{ fontSize: '0.75rem', opacity: 0.8 }}>{data.name}</div>
                                            <div style={{ fontWeight: 'bold', color: 'var(--accent-primary)' }}>{Math.round(data.hours)} <small>ч</small></div>
                                        </div>
                                    ))}
                                    {Object.keys(summaries.empTotals).length === 0 && <div style={{ color: 'var(--text-disabled)', fontSize: '0.9rem' }}>Нет назначений</div>}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.75rem' }}>
                <button className="btn btn-secondary" style={{ padding: '0.25rem 0.75rem', fontSize: '0.8rem' }} onClick={() => setShowColumnSettings(true)}>
                    <Settings2 size={14} style={{ marginRight: '0.5rem' }} /> Колонки
                </button>
            </div>

            {/* Edit Modal */}
            {isEditing && (
                <div className="card" style={{ marginBottom: '2rem', position: 'fixed', top: '5%', left: '10%', right: '10%', bottom: '5%', zIndex: 1000, overflowY: 'auto', border: '1px solid var(--accent-primary)', boxShadow: '0 0 50px rgba(0,0,0,0.5)', background: 'var(--bg-primary)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
                        <h2>{currentTask ? 'Редактировать Задачу' : 'Новая Задача'}</h2>
                        <div style={{ display: 'flex', gap: '1rem' }}>
                            <button type="button" className="btn btn-secondary" onClick={() => setIsEditing(false)}>Отмена</button>
                            <button onClick={handleSubmit} className="btn btn-primary" style={{ padding: '0.5rem 2rem' }}>Сохранить</button>
                        </div>
                    </div>

                    {/* Basic Info */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1.5rem', marginBottom: '2rem', background: 'var(--bg-secondary)', padding: '1.25rem', borderRadius: '12px' }}>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Результат (Название задачи)</label>
                            <textarea style={{ width: '100%', borderColor: 'var(--accent-primary)', minHeight: '60px', resize: 'vertical', padding: '0.5rem', fontFamily: 'inherit' }} value={formData.result} onChange={e => setFormData({ ...formData, result: e.target.value })} required rows={3} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Ценность (УТП)</label>
                            <textarea style={{ width: '100%', minHeight: '60px', resize: 'vertical', padding: '0.5rem', fontFamily: 'inherit' }} value={formData.value || ''} onChange={e => setFormData({ ...formData, value: e.target.value })} placeholder="Зачем это нужно?" rows={3} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Этап</label>
                            <select style={{ width: '100%' }} value={formData.stageId} onChange={e => setFormData({ ...formData, stageId: e.target.value })}>
                                <option value="">-- Без этапа --</option>
                                {projectStages.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Эпик</label>
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <select style={{ width: '100%' }} value={formData.epicId} onChange={e => setFormData({ ...formData, epicId: e.target.value })}>
                                    <option value="">Без эпика</option>
                                    {epics.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                                </select>
                                <button className="btn btn-secondary" onClick={() => setIsManagingEpics(true)} style={{ padding: '0.25rem 0.5rem' }}><Plus size={14} /></button>
                            </div>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Ссылка на задачу</label>
                            <input type="url" style={{ width: '100%' }} value={formData.externalLink || ''} onChange={e => setFormData({ ...formData, externalLink: e.target.value })} placeholder="https://..." />
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--accent-warning)', fontWeight: 'bold' }}>Сложность</label>
                                <select style={{ width: '100%', border: '2px solid var(--accent-warning)' }} value={formData.complexity} onChange={e => setFormData({ ...formData, complexity: Number(e.target.value) })}>
                                    {[1, 2, 3, 4].map(v => <option key={v} value={v}>{v}</option>)}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem' }}>Статус %</label>
                                <input type="number" style={{ width: '100%' }} value={formData.status} onChange={e => setFormData({ ...formData, status: Number(e.target.value) })} />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem' }}>Приоритет</label>
                                <input type="number" style={{ width: '100%' }} value={formData.priority} onChange={e => setFormData({ ...formData, priority: Number(e.target.value) })} />
                            </div>
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Дата старта</label>
                            <input type="date" style={{ width: '100%' }} value={formData.dates.start} onChange={e => setFormData({ ...formData, dates: { ...formData.dates, start: e.target.value } })} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Дата релиза</label>
                            <input type="date" style={{ width: '100%' }} value={formData.dates.release} onChange={e => setFormData({ ...formData, dates: { ...formData.dates, release: e.target.value } })} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Срок приемки (план)</label>
                            <input type="date" style={{ width: '100%' }} value={formData.plannedAcceptanceDate} onChange={e => setFormData({ ...formData, plannedAcceptanceDate: e.target.value })} />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Система-подпроект</label>
                            <input type="text" style={{ width: '100%' }} value={formData.subProject} onChange={e => setFormData({ ...formData, subProject: e.target.value })} placeholder="Введите систему или подпроект" />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Номер СД</label>
                            <input type="text" style={{ width: '100%' }} value={formData.sdNumber} onChange={e => setFormData({ ...formData, sdNumber: e.target.value })} placeholder="Введите номер СД" />
                        </div>
                        <div style={{ gridColumn: 'span 2' }}>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Объем работ</label>
                            <textarea style={{ width: '100%', minHeight: '100px', resize: 'vertical', padding: '0.5rem', fontFamily: 'inherit' }} value={formData.workVolume} onChange={e => setFormData({ ...formData, workVolume: e.target.value })} placeholder="Описание объема работ..." rows={5} />
                        </div>
                    </div>

                    {/* Role Sections - Only show roles assigned to project */}
                    <h3 style={{ marginBottom: '1rem' }}>Оценки по ролям</h3>
                    {projectRoles.length === 0 ? (
                        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                            На проект не назначены технологические роли. Добавьте роли в настройках проекта.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                            {projectRoles.map(role => {
                                const estimate = getRoleEstimate(role.id);
                                const assignments = getAssignmentsForRole(role.id);
                                return (
                                    <RoleSection
                                        key={role.id}
                                        roleId={role.id}
                                        roleName={role.name}
                                        color={role.color}
                                        isExpanded={expandedGroups[role.id] || false}
                                        onHeaderClick={handleHeaderClick}
                                        effort={estimate.hours}
                                        complexity={estimate.complexity}
                                        date={estimate.milestoneDate}
                                        description={estimate.description}
                                        assignments={assignments}
                                        employees={employees.filter(e => e.roleId === role.id || e.role?.id === role.id)}
                                        onAddAssignment={addAssignment}
                                        onUpdateAssignment={updateAssignment}
                                        onRemoveAssignment={removeAssignment}
                                        onEffortChange={(val) => updateRoleEstimate(role.id, 'hours', Number(val))}
                                        onComplexityChange={(val) => updateRoleEstimate(role.id, 'complexity', Number(val))}
                                        onDateChange={(val) => updateRoleEstimate(role.id, 'milestoneDate', val)}
                                        onDescriptionChange={(val) => updateRoleEstimate(role.id, 'description', val)}
                                    />
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
            {isEditing && <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', zIndex: 999 }} onClick={() => setIsEditing(false)}></div>}

            {viewMode === 'TABLE' ? (
                <>
                    <div className="table-container" style={{ maxHeight: '70vh', overflow: 'auto', position: 'relative' }}>
                        <table style={{ fontSize: '0.82rem', borderCollapse: 'separate', borderSpacing: 0 }}>
                            <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                                <tr>
                                    {columns.filter(c => c.visible).map(col => (
                                        <th key={col.id} style={{ minWidth: col.width, padding: '0.5rem' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                                <div
                                                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}
                                                    onClick={() => setSort({ colId: col.id, direction: sort.colId === col.id && sort.direction === 'asc' ? 'desc' : 'asc' })}
                                                >
                                                    <span>{col.label}</span>
                                                    <div style={{ display: 'flex', flexDirection: 'column', opacity: sort.colId === col.id ? 1 : 0.2 }}>
                                                        {(!sort.colId || (sort.colId === col.id && sort.direction === 'asc')) && <ArrowUp size={10} />}
                                                        {(!sort.colId || (sort.colId === col.id && sort.direction === 'desc')) && <ArrowDown size={10} />}
                                                    </div>
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', background: 'rgba(255,255,255,0.05)', borderRadius: '4px', padding: '2px 4px' }}>
                                                    <Search size={10} style={{ opacity: 0.5, marginRight: '4px' }} />
                                                    <input
                                                        style={{ background: 'transparent', border: 'none', fontSize: '0.7rem', width: '100%', color: 'var(--text-primary)', padding: 0 }}
                                                        placeholder="Фильтр..."
                                                        value={filters[col.id] || ''}
                                                        onChange={e => { setFilters({ ...filters, [col.id]: e.target.value }); setCurrentPage(1); }}
                                                        onClick={e => e.stopPropagation()}
                                                    />
                                                </div>
                                            </div>
                                        </th>
                                    ))}
                                    <th style={{ width: '80px' }}>Действия</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedTasks.map(task => {
                                    const totalHours = (task.roleDetails || []).reduce((a, b) => a + (b.hoursEstimate || 0), 0);
                                    const stageName = task.stage?.name || getStageName(task.stageId);

                                    return (
                                        <tr key={task.id}>
                                            {columns.filter(c => c.visible).map(col => {
                                                switch (col.id) {
                                                    case 'stage': return <td key={col.id}><span className="badge badge-purple" style={{ whiteSpace: 'nowrap' }}>{stageName}</span></td>;
                                                    case 'sdNumber': return <td key={col.id}><span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>{task.sdNumber || '-'}</span></td>;
                                                    case 'subProject': return <td key={col.id} title={task.subProject}><span style={{ fontSize: '0.75rem' }}>{task.subProject || '-'}</span></td>;
                                                    case 'epic': return <td key={col.id}><span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{getEpicName(task.epicId)}</span></td>;
                                                    case 'result': return (
                                                        <td key={col.id} style={{ fontWeight: '600', fontSize: '0.9rem' }}>
                                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                                <span>{task.result}</span>
                                                                {task.workVolume && <small style={{ fontWeight: 'normal', color: 'var(--text-secondary)', marginTop: '0.25rem', fontSize: '0.75rem' }}>{task.workVolume}</small>}
                                                            </div>
                                                        </td>
                                                    );
                                                    case 'complexity': return (
                                                        <td key={col.id} style={{ textAlign: 'center' }}>
                                                            <span className={`badge ${task.complexityGlobal >= 3 ? 'badge-red' : task.complexityGlobal === 2 ? 'badge-yellow' : 'badge-green'}`} style={{ fontSize: '0.8rem' }}>
                                                                {task.complexityGlobal}
                                                            </span>
                                                        </td>
                                                    );
                                                    case 'status': return (
                                                        <td key={col.id}>
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                <div style={{ flex: 1, background: 'var(--bg-tertiary)', height: '6px', borderRadius: '4px', minWidth: '40px' }}>
                                                                    <div style={{ width: `${task.statusPercent || 0}%`, background: 'var(--accent-success)', height: '100%', borderRadius: '4px' }}></div>
                                                                </div>
                                                                <span style={{ fontSize: '0.7rem' }}>{task.statusPercent || 0}%</span>
                                                            </div>
                                                        </td>
                                                    );
                                                    case 'hours': return <td key={col.id}><strong>{totalHours}</strong></td>;
                                                    case 'cost': return <td key={col.id} style={{ color: 'var(--accent-warning)', fontWeight: 'bold' }}>{(task.estimatedCost || 0).toLocaleString()} <small>₽</small></td>;
                                                    case 'acceptance': return <td key={col.id} style={{ fontSize: '0.75rem' }}>{task.plannedAcceptanceDate ? new Date(task.plannedAcceptanceDate).toLocaleDateString() : '-'}</td>;
                                                    default:
                                                        if (col.id.startsWith('role_')) {
                                                            const rId = col.id.replace('role_', '');
                                                            const est = task.roleDetails?.find(rd => rd.roleId === rId);
                                                            return <td key={col.id} style={{ textAlign: 'center' }}>{est?.hoursEstimate || '-'}</td>;
                                                        }
                                                        return <td key={col.id}></td>;
                                                }
                                            })}
                                            <td>
                                                <div style={{ display: 'flex', gap: '0.25rem' }}>
                                                    <button className="btn btn-secondary" style={{ padding: '0.25rem' }} onClick={() => startEdit(task)}>
                                                        <Edit2 size={14} />
                                                    </button>
                                                    <button className="btn btn-secondary" style={{ padding: '0.25rem', color: 'var(--danger)' }} onClick={() => handleDeleteTask(task.id)}>
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        {processedTasks.length === 0 && (
                            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-disabled)' }}>Задачи не найдены</div>
                        )}
                    </div>

                    {/* Pagination Controls */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1rem', padding: '0.5rem', background: 'var(--bg-secondary)', borderRadius: '8px' }}>
                        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                            Показано {paginatedTasks.length} из {processedTasks.length} задач
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                            <button
                                className="btn btn-secondary"
                                disabled={currentPage === 1}
                                onClick={() => setCurrentPage(p => p - 1)}
                                style={{ padding: '6px' }}
                            >
                                <ChevronLeft size={16} />
                            </button>
                            <span style={{ fontSize: '0.9rem', fontWeight: 'bold', minWidth: '80px', textAlign: 'center' }}>
                                {currentPage} / {totalPages || 1}
                            </span>
                            <button
                                className="btn btn-secondary"
                                disabled={currentPage >= totalPages}
                                onClick={() => setCurrentPage(p => p + 1)}
                                style={{ padding: '6px' }}
                            >
                                <ChevronRight size={16} />
                            </button>
                        </div>
                    </div>
                </>
            ) : (
                <div className="card" style={{ padding: '1rem', overflowX: 'auto', background: 'var(--bg-primary)' }}>
                    <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                        <div style={{ display: 'flex', background: 'var(--bg-tertiary)', borderRadius: '6px', padding: '2px' }}>
                            <button
                                className={`btn-sm ${ganttViewMode === ViewMode.Day ? 'selected' : ''}`}
                                style={{
                                    background: ganttViewMode === ViewMode.Day ? 'var(--accent-primary)' : 'transparent',
                                    color: ganttViewMode === ViewMode.Day ? '#fff' : 'var(--text-secondary)',
                                    border: 'none', padding: '4px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem'
                                }}
                                onClick={() => setGanttViewMode(ViewMode.Day)}
                            >
                                День
                            </button>
                            <button
                                className={`btn-sm ${ganttViewMode === ViewMode.Month ? 'selected' : ''}`}
                                style={{
                                    background: ganttViewMode === ViewMode.Month ? 'var(--accent-primary)' : 'transparent',
                                    color: ganttViewMode === ViewMode.Month ? '#fff' : 'var(--text-secondary)',
                                    border: 'none', padding: '4px 12px', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem'
                                }}
                                onClick={() => setGanttViewMode(ViewMode.Month)}
                            >
                                Месяц
                            </button>
                        </div>
                    </div>
                    {ganttTasks.length > 0 ? (
                        <Gantt
                            tasks={ganttTasks}
                            viewMode={ganttViewMode}
                            locale="ru"
                            listCellWidth=""
                            columnWidth={ganttViewMode === ViewMode.Month ? 300 : 65}
                            barFill={60}
                            barCornerRadius={4}
                            barProgressColor="var(--accent-primary)"
                            barProgressSelectedColor="var(--accent-primary)"
                            barBackgroundColor="var(--bg-tertiary)"
                            barBackgroundSelectedColor="var(--bg-secondary)"
                            projectBackgroundColor="var(--bg-tertiary)"
                            projectBackgroundSelectedColor="var(--bg-secondary)"
                            milestoneBackgroundColor="var(--accent-warning)"
                            milestoneBackgroundSelectedColor="var(--accent-warning)"
                            arrowColor="var(--text-secondary)"
                            fontFamily="inherit"
                            fontSize="12px"
                            rowHeight={50}
                            headerHeight={50}
                            onDoubleClick={task => {
                                const original = tasks.find(t => t.id === task.id);
                                if (original) startEdit(original);
                            }}
                        />
                    ) : (
                        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                            Нет задач с установленными датами для отображения на диаграмме Ганта
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

export default WBS;
