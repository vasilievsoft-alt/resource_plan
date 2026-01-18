import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useData } from '../context/DataContext';
import { epicsApi } from '../api/client';
import { Plus, Edit2, LayoutList, Calendar as CalendarIcon, ChevronDown, ChevronRight, X, Trash2, ExternalLink } from 'lucide-react';
import { addDays } from 'date-fns';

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
                            <input type="text" style={{ width: '100%' }} value={description || ''} onChange={e => onDescriptionChange(e.target.value)} />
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
    const [isEditing, setIsEditing] = useState(false);
    const [currentTask, setCurrentTask] = useState(null);
    const [expandedGroups, setExpandedGroups] = useState({});

    // Epics State
    const [epics, setEpics] = useState([]);
    const [isManagingEpics, setIsManagingEpics] = useState(false);
    const [newEpic, setNewEpic] = useState({ name: '', kaitenId: '' });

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

    const handleDeleteEpic = async (id) => {
        if (!confirm('Удалить эпик?')) return;
        try {
            await epicsApi.delete(id);
            setEpics(epics.filter(e => e.id !== id));
        } catch (error) {
            console.error('Failed to delete epic', error);
        }
    };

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
            stageId: data.stageId || null,
            system: data.system || null,
            epicId: data.epicId || null,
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
            stageId: apiTask.stageId || '',
            system: apiTask.system || '',
            epicId: apiTask.epicId || '',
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
                <div className="card" style={{ marginBottom: '2rem', border: '1px solid var(--accent-primary)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
                        <h3>Управление Эпиками</h3>
                        <button onClick={() => setIsManagingEpics(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={18} /></button>
                    </div>
                    <div style={{ display: 'flex', gap: '1rem', marginBottom: '1rem' }}>
                        <input placeholder="Название эпика" value={newEpic.name} onChange={e => setNewEpic({ ...newEpic, name: e.target.value })} style={{ flex: 1 }} />
                        <input placeholder="Kaiten ID" value={newEpic.kaitenId || ''} onChange={e => setNewEpic({ ...newEpic, kaitenId: e.target.value })} style={{ width: '150px' }} />
                        <button className="btn btn-primary" onClick={handleAddEpic}>Добавить</button>
                    </div>
                    <ul style={{ listStyle: 'none', padding: 0 }}>
                        {epics.map(epic => (
                            <li key={epic.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem', borderBottom: '1px solid var(--border-color)' }}>
                                <span>{epic.name} <small style={{ color: 'var(--text-secondary)' }}>({epic.kaitenId || '-'})</small></span>
                                <button onClick={() => handleDeleteEpic(epic.id)} style={{ color: 'var(--accent-danger)', background: 'none', border: 'none', cursor: 'pointer' }}><Trash2 size={16} /></button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}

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
                            <input type="text" style={{ width: '100%', borderColor: 'var(--accent-primary)' }} value={formData.result} onChange={e => setFormData({ ...formData, result: e.target.value })} required />
                        </div>
                        <div>
                            <label style={{ display: 'block', marginBottom: '0.5rem' }}>Ценность (УТП)</label>
                            <input type="text" style={{ width: '100%' }} value={formData.value || ''} onChange={e => setFormData({ ...formData, value: e.target.value })} placeholder="Зачем это нужно?" />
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
                            <textarea style={{ width: '100%', height: '60px', padding: '0.5rem' }} value={formData.workVolume} onChange={e => setFormData({ ...formData, workVolume: e.target.value })} placeholder="Описание объема работ..." />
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
                <div className="table-container" style={{ maxHeight: '80vh', overflow: 'auto' }}>
                    <table style={{ fontSize: '0.82rem' }}>
                        <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                            <tr>
                                <th>Этап</th>
                                <th>SD</th>
                                <th>Система</th>
                                <th>Эпик</th>
                                <th style={{ minWidth: '200px' }}>Результат / Задача</th>
                                <th>Сложн.</th>
                                <th>Статус</th>
                                <th>Total (ч)</th>
                                <th>Стоимость (₽)</th>
                                <th>Приемка</th>
                                <th></th>
                            </tr>
                        </thead>
                        <tbody>
                            {projectTasks.map(task => {
                                const totalHours = (task.roleDetails || []).reduce((a, b) => a + (b.hoursEstimate || 0), 0);
                                const assignedCount = (task.assignments && task.assignments.length) || 0;
                                const stageName = task.stage?.name || getStageName(task.stageId);

                                return (
                                    <tr key={task.id}>
                                        <td><span className="badge badge-purple">{stageName}</span></td>
                                        <td><span style={{ fontSize: '0.75rem', fontWeight: 'bold' }}>{task.sdNumber || '-'}</span></td>
                                        <td title={task.subProject}><span style={{ fontSize: '0.75rem' }}>{task.subProject || '-'}</span></td>
                                        <td><span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{getEpicName(task.epicId)}</span></td>
                                        <td style={{ fontWeight: '600', fontSize: '0.9rem' }}>
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                <span>{task.result}</span>
                                                {task.workVolume && <small style={{ fontWeight: 'normal', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>{task.workVolume}</small>}
                                            </div>
                                        </td>
                                        <td style={{ textAlign: 'center' }}>
                                            <span className={`badge ${task.complexityGlobal >= 3 ? 'badge-red' : task.complexityGlobal === 2 ? 'badge-yellow' : 'badge-green'}`} style={{ fontSize: '0.8rem' }}>
                                                {task.complexityGlobal}
                                            </span>
                                        </td>
                                        <td>
                                            <div style={{ width: '60px', background: 'var(--bg-tertiary)', height: '6px', borderRadius: '4px' }}>
                                                <div style={{ width: `${task.statusPercent || 0}%`, background: 'var(--accent-success)', height: '100%', borderRadius: '4px' }}></div>
                                            </div>
                                        </td>
                                        <td><strong>{totalHours}</strong></td>
                                        <td style={{ color: 'var(--accent-warning)', fontWeight: 'bold' }}>{(task.estimatedCost || 0).toLocaleString()} ₽</td>
                                        <td style={{ fontSize: '0.75rem' }}>{task.plannedAcceptanceDate ? new Date(task.plannedAcceptanceDate).toLocaleDateString() : '-'}</td>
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
                </div>
            ) : (
                <div className="card">
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                        Гант временно отключен для обновления структуры данных.
                    </div>
                </div>
            )}
        </div>
    );
};

export default WBS;
