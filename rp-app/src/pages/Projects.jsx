import React, { useState } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Plus, Edit2, Trash2, ChevronDown, ChevronUp, Upload, FileDown, CheckCircle, AlertCircle, Loader2, Shield, FileOutput, History, X } from 'lucide-react';
import { adminApi, projectsApi, wbsVersionsApi } from '../api/client';
import { exportProjectToXlsx } from '../utils/exportUtils';

// Результат импорта WBS (используется в модалке и в строке проекта)
const WbsImportResult = ({ result, error }) => {
    if (error) {
        return (
            <div style={{
                marginTop: '1rem',
                padding: '0.75rem',
                backgroundColor: 'rgba(239, 68, 68, 0.1)',
                borderRadius: '8px',
                color: '#ef4444',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.875rem'
            }}>
                <AlertCircle size={16} />
                <span>{error}</span>
            </div>
        );
    }
    if (!result) return null;
    return (
        <div style={{
            marginTop: '1rem',
            padding: '1rem',
            backgroundColor: 'rgba(34, 197, 94, 0.05)',
            border: '1px solid rgba(34, 197, 94, 0.1)',
            borderRadius: '8px',
            fontSize: '0.875rem'
        }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#22c55e', marginBottom: '0.5rem' }}>
                <CheckCircle size={16} />
                <span style={{ fontWeight: '600' }}>WBS успешно импортирована</span>
            </div>
            <div style={{ display: 'flex', gap: '1.5rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                {result.rowsProcessed > 0 && <span>Строк обработано: <strong>{result.rowsProcessed}</strong></span>}
                <span>Этапов: <strong>{result.stages}</strong>{result.stagesReused > 0 && ` (+${result.stagesReused} существ.)`}</span>
                <span>Эпиков: <strong>{result.epics}</strong>{result.epicsReused > 0 && ` (+${result.epicsReused} существ.)`}</span>
                <span>Задач: <strong>{result.tasks}</strong></span>
                {!!result.tasksUpdated && <span>Обновлено задач: <strong>{result.tasksUpdated}</strong></span>}
                {result.versionCreated != null && <span style={{ color: '#22c55e' }}>Создана версия <strong>v{result.versionCreated}</strong> (актуальная)</span>}
                {result.rolesAssigned > 0 && <span>Оценок ролей: <strong>{result.rolesAssigned}</strong></span>}
                {result.projectRolesCreated > 0 && <span>Ролей проекта: <strong>{result.projectRolesCreated}</strong></span>}
            </div>
            {result.missingRoles && result.missingRoles.length > 0 && (
                <div style={{ marginTop: '0.75rem', padding: '0.5rem', backgroundColor: 'rgba(245, 158, 11, 0.1)', borderRadius: '4px', color: '#f59e0b' }}>
                    <span style={{ fontWeight: '500' }}>⚠️ Не найдены роли:</span> {result.missingRoles.join(', ')}
                </div>
            )}
        </div>
    );
};

const Projects = () => {
    const { projects, addProject, updateProject, deleteProject, roles, erpRoles, employees, reloadProject, useApi } = useData();
    // Ролевая модель: создание/удаление проектов — админ, редактирование данных — МП (и админ)
    const { isAdmin, canEditProjectData, canEditWbs } = useAuth();
    const [isEditing, setIsEditing] = useState(false);
    const [currentProject, setCurrentProject] = useState(null);
    const [expandedProject, setExpandedProject] = useState(null);
    const [isImporting, setIsImporting] = useState(false);
    const [isExporting, setIsExporting] = useState(null); // stores projectId being exported
    const [importResult, setImportResult] = useState(null);
    const [importError, setImportError] = useState(null);
    const rowImportInputRef = useRef(null);
    const [lastImportProjectId, setLastImportProjectId] = useState(null);

    // Общий запуск импорта WBS (из строки проекта и из модалки редактирования)
    const runWbsImport = async (projectId, file, inputEl) => {
        setIsImporting(true);
        setImportError(null);
        setImportResult(null);
        setLastImportProjectId(projectId);
        try {
            const res = await adminApi.importWBS(projectId, file);
            setImportResult(res.results);
            setExpandedProject(projectId); // показать результат в строке проекта
            await reloadProject(projectId);
            loadProjectVersions(projectId);
        } catch (err) {
            setImportError(err.response?.data?.error || 'Ошибка при импорте WBS');
        } finally {
            setIsImporting(false);
            if (inputEl) inputEl.value = '';
        }
    };

    const handleRowImportClick = (project) => {
        setLastImportProjectId(project.id);
        setExpandedProject(project.id);
        rowImportInputRef.current?.click();
    };

    // WBS versions per project: { [projectId]: { versions, actualVersionId, isLoading } }
    const [projectVersions, setProjectVersions] = useState({});

    const loadProjectVersions = async (projectId) => {
        setProjectVersions(prev => ({ ...prev, [projectId]: { ...(prev[projectId] || {}), isLoading: true } }));
        try {
            const res = await wbsVersionsApi.list(projectId);
            setProjectVersions(prev => ({ ...prev, [projectId]: { versions: res.versions || [], actualVersionId: res.actualVersionId } }));
        } catch (err) {
            console.error('Failed to load WBS versions:', err);
            setProjectVersions(prev => ({ ...prev, [projectId]: { versions: [], actualVersionId: null } }));
        }
    };

    const handleAssignActualVersion = async (projectId, versionId) => {
        const info = projectVersions[projectId];
        const ver = info?.versions?.find(v => v.id === versionId);
        if (!confirm(`Назначить v${ver?.version} актуальной? Текущий состав задач проекта будет заменён содержимым этой версии.`)) return;
        try {
            await wbsVersionsApi.setActual(projectId, versionId);
            await Promise.all([loadProjectVersions(projectId), reloadProject(projectId)]);
        } catch (err) {
            alert('Ошибка назначения версии: ' + err.message);
        }
    };

    const toggleExpand = (projectId) => {
        const next = expandedProject === projectId ? null : projectId;
        setExpandedProject(next);
        if (next && useApi && !projectVersions[next]) loadProjectVersions(next);
    };

    const initialFormState = {
        name: '',
        contractCode: '',
        stages: [{ name: '', erpName: '', startDate: '', endDate: '' }],
        roleIds: [],
        hourRate: 0
    };
    const [formData, setFormData] = useState(initialFormState);

    const startEdit = (project) => {
        setCurrentProject(project);
        setFormData({
            name: project.name,
            contractCode: project.contractCode,
            stages: project.stages?.length > 0 ? project.stages.map(s => ({
                id: s.id,
                name: s.name,
                erpName: s.erpName || '',
                startDate: s.startDate ? s.startDate.split('T')[0] : '',
                endDate: s.endDate ? s.endDate.split('T')[0] : ''
            })) : [{ name: '', erpName: '', startDate: '', endDate: '' }],
            roleIds: project.projectRoles?.map(pr => pr.roleId) || [],
            hourRate: project.hourRate || 0
        });
        setIsEditing(true);
    };

    const startNew = () => {
        setCurrentProject(null);
        setFormData(initialFormState);
        setIsEditing(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        const filteredStages = formData.stages.filter(s => s.name.trim());
        const projectData = {
            name: formData.name,
            contractCode: formData.contractCode,
            stages: filteredStages.map(s => ({
                id: s.id,
                name: s.name,
                erpName: s.erpName || null,
                startDate: s.startDate || null,
                endDate: s.endDate || null
            })),
            roleIds: formData.roleIds,
            hourRate: Number(formData.hourRate)
        };

        try {
            if (currentProject) {
                await updateProject({ ...projectData, id: currentProject.id });
            } else {
                await addProject(projectData);
            }
            setIsEditing(false);
        } catch (err) {
            alert('Ошибка сохранения: ' + err.message);
        }
    };

    const handleDelete = async (projectId) => {
        if (window.confirm('Удалить проект? Это действие необратимо.')) {
            try {
                await deleteProject(projectId);
            } catch (err) {
                alert('Ошибка удаления: ' + err.message);
            }
        }
    };

    const handleExport = async (project) => {
        try {
            setIsExporting(project.id);
            const fullWbs = await projectsApi.getWBS(project.id);
            exportProjectToXlsx(project, fullWbs, erpRoles, employees);
        } catch (err) {
            console.error('Export failed:', err);
            alert('Ошибка экспорта: ' + err.message);
        } finally {
            setIsExporting(null);
        }
    };

    const addStageRow = () => {
        setFormData({
            ...formData,
            stages: [...formData.stages, { name: '', erpName: '', startDate: '', endDate: '' }]
        });
    };

    const updateStageRow = (index, field, value) => {
        const newStages = [...formData.stages];
        newStages[index][field] = value;
        setFormData({ ...formData, stages: newStages });
    };

    const removeStageRow = (index) => {
        setFormData({
            ...formData,
            stages: formData.stages.filter((_, i) => i !== index)
        });
    };

    const toggleRole = (roleId) => {
        setFormData(prev => ({
            ...prev,
            roleIds: prev.roleIds.includes(roleId)
                ? prev.roleIds.filter(id => id !== roleId)
                : [...prev.roleIds, roleId]
        }));
    };

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <h1>Проекты</h1>
                {isAdmin && (
                    <button className="btn btn-primary" onClick={startNew}>
                        <Plus size={18} style={{ marginRight: '0.5rem' }} /> Добавить проект
                    </button>
                )}
            </div>

            {isEditing && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', zIndex: 1500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
                    <div className="card" style={{ width: '100%', maxWidth: '900px', maxHeight: '92vh', overflowY: 'auto', border: '1px solid var(--accent-primary)', animation: 'fadeIn 0.3s' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                            <h2 style={{ margin: 0 }}>{currentProject ? 'Редактировать проект' : 'Новый проект'}</h2>
                            <button type="button" onClick={() => setIsEditing(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={24} /></button>
                        </div>
                        <form onSubmit={handleSubmit}>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem', marginBottom: '1.5rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Название</label>
                                <input
                                    type="text"
                                    style={{ width: '100%' }}
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    required
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Шифр договора</label>
                                <input
                                    type="text"
                                    style={{ width: '100%' }}
                                    value={formData.contractCode}
                                    onChange={e => setFormData({ ...formData, contractCode: e.target.value })}
                                    required
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Стоимость часа (проектная)</label>
                                <input
                                    type="number"
                                    style={{ width: '100%' }}
                                    value={formData.hourRate}
                                    onChange={e => setFormData({ ...formData, hourRate: Number(e.target.value) })}
                                />
                            </div>
                        </div>

                        {/* Этапы */}
                        <div style={{ marginBottom: '1.5rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Этапы</label>
                            {formData.stages.map((stage, idx) => (
                                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '2fr 2fr 1fr 1fr auto', gap: '0.5rem', marginBottom: '0.5rem', alignItems: 'center' }}>
                                    <input
                                        type="text"
                                        placeholder="Название этапа"
                                        value={stage.name}
                                        onChange={e => updateStageRow(idx, 'name', e.target.value)}
                                    />
                                    <input
                                        type="text"
                                        placeholder="ERP название"
                                        value={stage.erpName}
                                        onChange={e => updateStageRow(idx, 'erpName', e.target.value)}
                                    />
                                    <input
                                        type="date"
                                        value={stage.startDate}
                                        onChange={e => updateStageRow(idx, 'startDate', e.target.value)}
                                        title="Дата начала"
                                    />
                                    <input
                                        type="date"
                                        value={stage.endDate}
                                        onChange={e => updateStageRow(idx, 'endDate', e.target.value)}
                                        title="Дата завершения"
                                    />
                                    <button type="button" className="btn btn-secondary" style={{ padding: '0.25rem' }} onClick={() => removeStageRow(idx)}>
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            ))}
                            <button type="button" className="btn btn-secondary" onClick={addStageRow} style={{ marginTop: '0.5rem' }}>
                                <Plus size={16} /> Добавить этап
                            </button>
                        </div>

                        {/* Технологические роли */}
                        <div style={{ marginBottom: '1.5rem' }}>
                            <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Технологические роли проекта</label>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                                {roles.map(role => (
                                    <button
                                        key={role.id}
                                        type="button"
                                        className={formData.roleIds.includes(role.id) ? 'badge badge-green' : 'badge'}
                                        onClick={() => toggleRole(role.id)}
                                        style={{ cursor: 'pointer', border: '1px solid var(--border)', padding: '0.5rem 1rem' }}
                                    >
                                        {role.name}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                            <button type="button" className="btn btn-secondary" onClick={() => {
                                setIsEditing(false);
                                setImportResult(null);
                                setImportError(null);
                            }}>Отмена</button>
                            <button type="submit" className="btn btn-primary">Сохранить</button>
                        </div>

                        {/* WBS Import Section (Only for existing projects) */}
                        {currentProject && (
                            <div style={{ marginTop: '2rem', paddingTop: '2rem', borderTop: '1px solid var(--border-color)' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
                                    <div style={{
                                        width: '40px',
                                        height: '40px',
                                        borderRadius: '10px',
                                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: 'var(--accent-primary)'
                                    }}>
                                        <FileDown size={20} />
                                    </div>
                                    <div>
                                        <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>Импорт WBS из Excel</h3>
                                        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Загрузите .xlsx файл (лист "Оценка ТРЗ") для автоматического создания этапов и задач</p>
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                    <input
                                        type="file"
                                        id="wbs-import-input"
                                        accept=".xlsx"
                                        style={{ display: 'none' }}
                                        onChange={(e) => {
                                            const file = e.target.files[0];
                                            if (!file) return;
                                            runWbsImport(currentProject.id, file, e.target).then(updated => {
                                                if (updated) {
                                                    setCurrentProject(updated);
                                                    setFormData(prev => ({
                                                        ...prev,
                                                        stages: updated.stages?.length > 0 ? updated.stages.map(s => ({
                                                            id: s.id,
                                                            name: s.name,
                                                            erpName: s.erpName || '',
                                                            startDate: s.startDate ? s.startDate.split('T')[0] : '',
                                                            endDate: s.endDate ? s.endDate.split('T')[0] : ''
                                                        })) : [{ name: '', erpName: '', startDate: '', endDate: '' }],
                                                        roleIds: updated.projectRoles?.map(pr => pr.roleId) || []
                                                    }));
                                                }
                                            });
                                        }}
                                    />
                                    <label
                                        htmlFor="wbs-import-input"
                                        className="btn btn-secondary"
                                        style={{ cursor: isImporting ? 'not-allowed' : 'pointer', gap: '0.5rem' }}
                                    >
                                        {isImporting ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
                                        Выбрать файл и импортировать
                                    </label>
                                </div>

                                <WbsImportResult result={importResult} error={importError} />
                            </div>
                        )}
                    </form>
                    </div>
                </div>
            )}

            {/* Hidden input for row-level WBS import */}
            <input
                ref={rowImportInputRef}
                type="file"
                accept=".xlsx"
                style={{ display: 'none' }}
                onChange={(e) => {
                    const file = e.target.files[0];
                    if (!file || !lastImportProjectId) return;
                    runWbsImport(lastImportProjectId, file, e.target);
                }}
            />

            <div className="table-container">
                <table>
                    <thead>
                        <tr>
                            <th style={{ width: '40px' }}></th>
                            <th>Название проекта</th>
                            <th>Шифр договора</th>
                            <th>Этапы</th>
                            <th>Роли</th>
                            <th>Ставка</th>
                            <th style={{ width: '100px' }}>Действия</th>
                        </tr>
                    </thead>
                    <tbody>
                        {projects.map(project => (
                            <React.Fragment key={project.id}>
                                <tr>
                                    <td>
                                        <button
                                            className="btn btn-secondary"
                                            style={{ padding: '0.25rem' }}
                                            onClick={() => toggleExpand(project.id)}
                                        >
                                            {expandedProject === project.id ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                                        </button>
                                    </td>
                                    <td style={{ fontWeight: '500' }}>{project.name}</td>
                                    <td>
                                        <span className="badge badge-blue">{project.contractCode}</span>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                            {(project.stages || []).map((stage, idx) => (
                                                <span key={idx} className="badge badge-purple" style={{ color: 'var(--text-primary)', background: 'rgba(255,255,255,0.1)' }}>
                                                    {stage.name}
                                                </span>
                                            ))}
                                        </div>
                                    </td>
                                    <td>
                                        <span className="badge">{project.projectRoles?.length || 0} ролей</span>
                                    </td>
                                    <td>
                                        <span className="badge badge-yellow">{project.hourRate || 0} ₽</span>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                            {canEditProjectData && (
                                                <button className="btn btn-secondary" style={{ padding: '0.25rem' }} onClick={() => startEdit(project)} title="Редактировать данные проекта">
                                                    <Edit2 size={16} />
                                                </button>
                                            )}
                                            {canEditWbs && (
                                                <button
                                                    className="btn btn-secondary"
                                                    style={{ padding: '0.25rem' }}
                                                    onClick={() => handleRowImportClick(project)}
                                                    disabled={isImporting}
                                                    title="Импорт WBS из Excel (.xlsx, лист «Оценка ТРЗ»)"
                                                >
                                                    {isImporting && lastImportProjectId === project.id ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                                                </button>
                                            )}
                                            <button
                                                className="btn btn-secondary"
                                                style={{ padding: '0.25rem' }}
                                                onClick={() => handleExport(project)}
                                                disabled={isExporting === project.id}
                                                title="Экспорт в XLSX"
                                            >
                                                {isExporting === project.id ? <Loader2 size={16} className="animate-spin" /> : <FileOutput size={16} />}
                                            </button>
                                            {isAdmin && (
                                                <button className="btn btn-secondary" style={{ padding: '0.25rem', color: 'var(--danger)' }} onClick={() => handleDelete(project.id)} title="Удалить проект">
                                                    <Trash2 size={16} />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                                {expandedProject === project.id && (
                                    <tr>
                                        <td colSpan="6" style={{ background: 'var(--surface)' }}>
                                            <div style={{ padding: '1rem' }}>
                                                {lastImportProjectId === project.id && isImporting && (
                                                    <div style={{ marginBottom: '1rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                        <Loader2 size={16} className="animate-spin" /> Импорт WBS выполняется...
                                                    </div>
                                                )}
                                                {lastImportProjectId === project.id && !isImporting && (
                                                    <WbsImportResult result={importResult} error={importError} />
                                                )}
                                                <h4 style={{ marginBottom: '0.5rem' }}>Этапы:</h4>
                                                {(project.stages || []).length > 0 ? (
                                                    <table style={{ width: '100%', marginBottom: '1rem' }}>
                                                        <thead>
                                                            <tr>
                                                                <th>Название</th>
                                                                <th>ERP название</th>
                                                                <th>Начало</th>
                                                                <th>Завершение</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {project.stages.map(s => (
                                                                <tr key={s.id}>
                                                                    <td>{s.name}</td>
                                                                    <td>{s.erpName || '-'}</td>
                                                                    <td>{s.startDate ? new Date(s.startDate).toLocaleDateString() : '-'}</td>
                                                                    <td>{s.endDate ? new Date(s.endDate).toLocaleDateString() : '-'}</td>
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                ) : <p style={{ color: 'var(--text-secondary)' }}>Нет этапов</p>}

                                                <h4 style={{ marginBottom: '0.5rem' }}>Технологические роли:</h4>
                                                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                                                    {(project.projectRoles || []).map(pr => (
                                                        <span key={pr.id} className="badge badge-green">{pr.role?.name}</span>
                                                    ))}
                                                    {(project.projectRoles || []).length === 0 && <span style={{ color: 'var(--text-secondary)' }}>Нет назначенных ролей</span>}
                                                </div>

                                                {useApi && (
                                                    <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px dashed var(--border-color)' }}>
                                                        <h4 style={{ marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                            <History size={16} /> Актуальная версия WBS
                                                        </h4>
                                                        {(() => {
                                                            const info = projectVersions[project.id];
                                                            if (!info || info.isLoading) {
                                                                return <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>Загрузка версий...</span>;
                                                            }
                                                            if (!info.versions || info.versions.length === 0) {
                                                                return (
                                                                    <span style={{ color: 'var(--text-secondary)', fontSize: '0.85rem' }}>
                                                                        Версий ещё нет — они создаются при импорте WBS вручную на странице WBS.
                                                                    </span>
                                                                );
                                                            }
                                                            const isActualMissing = !info.actualVersionId;
                                                            return (
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                                                                    <select
                                                                        value={info.actualVersionId || ''}
                                                                        onChange={e => e.target.value && handleAssignActualVersion(project.id, e.target.value)}
                                                                        disabled={!canEditWbs}
                                                                        title={!canEditWbs ? 'Доступно только админу, РИП или ГИП' : undefined}
                                                                    >
                                                                        {isActualMissing && <option value="">— не назначена (используется последний импорт) —</option>}
                                                                        {info.versions.map(v => (
                                                                            <option key={v.id} value={v.id}>
                                                                                v{v.version}{v.label ? ` — ${v.label}` : ''} ({v.source}, от {new Date(v.createdAt).toLocaleDateString()})
                                                                            </option>
                                                                        ))}
                                                                    </select>
                                                                    <button className="btn btn-secondary" onClick={() => loadProjectVersions(project.id)}>
                                                                        Обновить
                                                                    </button>
                                                                    <small style={{ color: 'var(--text-secondary)' }}>
                                                                        Определяет состав задач и загрузку сотрудников; не обязана быть последней
                                                                    </small>
                                                                </div>
                                                            );
                                                        })()}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                )}
                            </React.Fragment>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default Projects;
