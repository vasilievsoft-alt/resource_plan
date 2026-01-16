import React, { useState } from 'react';
import { useData } from '../context/DataContext';
import { Plus, Edit2, Trash2, ChevronDown, ChevronUp } from 'lucide-react';

const Projects = () => {
    const { projects, addProject, updateProject, deleteProject, roles } = useData();
    const [isEditing, setIsEditing] = useState(false);
    const [currentProject, setCurrentProject] = useState(null);
    const [expandedProject, setExpandedProject] = useState(null);

    const initialFormState = {
        name: '',
        contractCode: '',
        stages: [{ name: '', erpName: '', startDate: '', endDate: '' }],
        roleIds: []
    };
    const [formData, setFormData] = useState(initialFormState);

    const startEdit = (project) => {
        setCurrentProject(project);
        setFormData({
            name: project.name,
            contractCode: project.contractCode,
            stages: project.stages?.length > 0 ? project.stages.map(s => ({
                name: s.name,
                erpName: s.erpName || '',
                startDate: s.startDate ? s.startDate.split('T')[0] : '',
                endDate: s.endDate ? s.endDate.split('T')[0] : ''
            })) : [{ name: '', erpName: '', startDate: '', endDate: '' }],
            roleIds: project.projectRoles?.map(pr => pr.roleId) || []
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
                name: s.name,
                erpName: s.erpName || null,
                startDate: s.startDate || null,
                endDate: s.endDate || null
            })),
            roleIds: formData.roleIds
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
                <button className="btn btn-primary" onClick={startNew}>
                    <Plus size={18} style={{ marginRight: '0.5rem' }} /> Добавить проект
                </button>
            </div>

            {isEditing && (
                <div className="card" style={{ marginBottom: '2rem', animation: 'fadeIn 0.3s' }}>
                    <h2 style={{ marginBottom: '1.5rem' }}>{currentProject ? 'Редактировать проект' : 'Новый проект'}</h2>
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
                            <button type="button" className="btn btn-secondary" onClick={() => setIsEditing(false)}>Отмена</button>
                            <button type="submit" className="btn btn-primary">Сохранить</button>
                        </div>
                    </form>
                </div>
            )}

            <div className="table-container">
                <table>
                    <thead>
                        <tr>
                            <th style={{ width: '40px' }}></th>
                            <th>Название проекта</th>
                            <th>Шифр договора</th>
                            <th>Этапы</th>
                            <th>Роли</th>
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
                                            onClick={() => setExpandedProject(expandedProject === project.id ? null : project.id)}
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
                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                            <button className="btn btn-secondary" style={{ padding: '0.25rem' }} onClick={() => startEdit(project)}>
                                                <Edit2 size={16} />
                                            </button>
                                            <button className="btn btn-secondary" style={{ padding: '0.25rem', color: 'var(--danger)' }} onClick={() => handleDelete(project.id)}>
                                                <Trash2 size={16} />
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                                {expandedProject === project.id && (
                                    <tr>
                                        <td colSpan="6" style={{ background: 'var(--surface)' }}>
                                            <div style={{ padding: '1rem' }}>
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
