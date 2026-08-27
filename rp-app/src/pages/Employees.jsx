import React, { useState, useEffect } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { Plus, Edit2, User, Loader, Trash2, X } from 'lucide-react';
import { kaitenApi } from '../api/client';

// Цвет метки Kaiten (совпадает с Departments)
const FACT_COLOR = '#f59e0b';

const Employees = () => {
    const { employees, departments, projects, roles, erpRoles, grades, ROLES, GRADES, addEmployee, updateEmployee, deleteEmployee, isLoading } = useData();
    // Ролевая модель: справочник сотрудников редактирует только админ
    const { isAdmin } = useAuth();
    const [isEditing, setIsEditing] = useState(false);
    const [currentEmployee, setCurrentEmployee] = useState(null);

    // Пользователи Kaiten для сопоставления
    const [kaitenUsers, setKaitenUsers] = useState([]);
    useEffect(() => {
        kaitenApi.getUsers().then(setKaitenUsers).catch(() => setKaitenUsers([]));
    }, []);

    // Use API roles/grades if available, fallback to mock ROLES/GRADES
    const availableRoles = roles?.length > 0 ? roles : (ROLES ? Object.values(ROLES) : []);
    const availableGrades = grades?.length > 0 ? grades : (GRADES || []);
    const availableErpRoles = erpRoles || [];

    const initialFormState = {
        fullName: '',
        roleId: availableRoles[0]?.id || '',
        gradeId: availableGrades[0]?.id || '',
        departmentId: departments[0]?.id || '',
        erpRoleId: '',
        rate: 100,
        kaitenUserId: ''
    };
    const [formData, setFormData] = useState(initialFormState);

    // Loading state
    if (isLoading) {
        return (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '50vh' }}>
                <Loader size={32} className="spin" />
                <span style={{ marginLeft: '1rem' }}>Загрузка данных...</span>
            </div>
        );
    }

    const startEdit = (emp) => {
        setCurrentEmployee(emp);
        setFormData({
            fullName: emp.fullName || emp.name || '',
            roleId: emp.roleId || emp.role?.id || '',
            gradeId: emp.gradeId || emp.grade?.id || '',
            departmentId: emp.departmentId || '',
            erpRoleId: emp.erpRoleId || emp.erpRole?.id || '',
            rate: emp.rate || 100,
            kaitenUserId: emp.kaitenUserId != null ? String(emp.kaitenUserId) : ''
        });
        setIsEditing(true);
    };

    const startNew = () => {
        setCurrentEmployee(null);
        setFormData(initialFormState);
        setIsEditing(true);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        try {
            const data = {
                fullName: formData.fullName,
                roleId: formData.roleId,
                gradeId: formData.gradeId,
                departmentId: formData.departmentId,
                erpRoleId: formData.erpRoleId || null,
                rate: formData.rate,
                kaitenUserId: formData.kaitenUserId || null
            };
            if (currentEmployee) {
                await updateEmployee({ ...data, id: currentEmployee.id });
            } else {
                await addEmployee(data);
            }
            setIsEditing(false);
        } catch (err) {
            alert('Ошибка при сохранении: ' + err.message);
        }
    };

    const handleDelete = async (empId) => {
        if (window.confirm('Удалить сотрудника?')) {
            try {
                await deleteEmployee(empId);
            } catch (err) {
                alert('Ошибка удаления: ' + err.message);
            }
        }
    };

    const getDepartmentName = (id) => departments.find(d => d.id === id)?.name || id;
    const getProjectName = (id) => projects.find(p => p.id === id)?.name || id;

    // Helper: Get employee project load (works with both API allocations and mock projectLoad)
    const getEmployeeProjectLoad = (emp) => {
        if (emp.allocations && Array.isArray(emp.allocations)) {
            const loadMap = {};
            emp.allocations.forEach(alloc => {
                const projId = alloc.projectId || alloc.project?.id;
                if (projId) {
                    if (!loadMap[projId]) {
                        loadMap[projId] = { projectId: projId, load: 0, count: 0, projectName: alloc.project?.name };
                    }
                    loadMap[projId].load += alloc.loadPercent || 0;
                    loadMap[projId].count += 1;
                }
            });
            return Object.values(loadMap).map(item => ({
                projectId: item.projectId,
                load: Math.round(item.load / (item.count || 1)),
                projectName: item.projectName
            }));
        }
        if (emp.projectLoad && Array.isArray(emp.projectLoad)) {
            return emp.projectLoad;
        }
        return [];
    };

    // Get employee display values (works with both formats)
    const getEmployeeName = (emp) => emp.fullName || emp.name || 'Unknown';
    const getEmployeeRole = (emp) => emp.role?.name || emp.role || 'N/A';
    const getEmployeeGrade = (emp) => emp.grade?.name || emp.grade || 'N/A';
    const getEmployeeDept = (emp) => emp.department?.name || getDepartmentName(emp.departmentId);
    const getEmployeeErpRole = (emp) => emp.erpRole?.name || '-';

    return (
        <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <h1>Сотрудники ({employees.length})</h1>
                {isAdmin && (
                    <button className="btn btn-primary" onClick={startNew}>
                        <Plus size={18} style={{ marginRight: '0.5rem' }} /> Добавить сотрудника
                    </button>
                )}
            </div>

            {isEditing && (
                <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(6px)', zIndex: 1500, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1.5rem' }}>
                    <div className="card" style={{ width: '100%', maxWidth: '760px', maxHeight: '92vh', overflowY: 'auto', border: '1px solid var(--accent-primary)', animation: 'fadeIn 0.3s' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
                            <h2 style={{ margin: 0 }}>{currentEmployee ? 'Редактировать сотрудника' : 'Новый сотрудник'}</h2>
                            <button type="button" onClick={() => setIsEditing(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={24} /></button>
                        </div>
                        <form onSubmit={handleSubmit}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1.5rem', marginBottom: '1.5rem' }}>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>ФИО</label>
                                <input
                                    type="text"
                                    style={{ width: '100%' }}
                                    value={formData.fullName}
                                    onChange={e => setFormData({ ...formData, fullName: e.target.value })}
                                    required
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Технологическая роль</label>
                                <select
                                    style={{ width: '100%' }}
                                    value={formData.roleId}
                                    onChange={e => setFormData({ ...formData, roleId: e.target.value })}
                                    required
                                >
                                    <option value="">-- Выберите роль --</option>
                                    {availableRoles.map(r => (
                                        <option key={r.id || r} value={r.id || r}>{r.name || r}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Грейд</label>
                                <select
                                    style={{ width: '100%' }}
                                    value={formData.gradeId}
                                    onChange={e => setFormData({ ...formData, gradeId: e.target.value })}
                                    required
                                >
                                    <option value="">-- Выберите грейд --</option>
                                    {availableGrades.map(g => (
                                        <option key={g.id || g} value={g.id || g}>{g.name || g}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Отдел</label>
                                <select style={{ width: '100%' }} value={formData.departmentId} onChange={e => setFormData({ ...formData, departmentId: e.target.value })} required>
                                    <option value="">-- Выберите отдел --</option>
                                    {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>ERP Роль</label>
                                <select
                                    style={{ width: '100%' }}
                                    value={formData.erpRoleId}
                                    onChange={e => setFormData({ ...formData, erpRoleId: e.target.value })}
                                >
                                    <option value="">-- Не указана --</option>
                                    {availableErpRoles.map(r => (
                                        <option key={r.id} value={r.id}>{r.name}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>Ставка (%)</label>
                                <input
                                    type="number"
                                    min="10"
                                    max="100"
                                    step="10"
                                    style={{ width: '100%' }}
                                    value={formData.rate}
                                    onChange={e => setFormData({ ...formData, rate: parseInt(e.target.value) || 100 })}
                                />
                            </div>
                            <div>
                                <label style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--text-secondary)' }}>
                                    Пользователь Kaiten
                                </label>
                                {kaitenUsers.length > 0 ? (
                                    <select
                                        style={{ width: '100%' }}
                                        value={formData.kaitenUserId || ''}
                                        onChange={e => setFormData({ ...formData, kaitenUserId: e.target.value })}
                                    >
                                        <option value="">-- Не сопоставлен --</option>
                                        {kaitenUsers.map(u => (
                                            <option key={u.id} value={u.id}>{u.fullName}{u.email ? ` (${u.email})` : ''}</option>
                                        ))}
                                    </select>
                                ) : (
                                    <input
                                        type="text"
                                        style={{ width: '100%' }}
                                        placeholder="Kaiten недоступен — введите ID вручную"
                                        value={formData.kaitenUserId || ''}
                                        onChange={e => setFormData({ ...formData, kaitenUserId: e.target.value })}
                                    />
                                )}
                                <small style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                    Нужен для учёта фактических часов из Kaiten
                                </small>
                            </div>
                        </div>
                        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end' }}>
                            <button type="button" className="btn btn-secondary" onClick={() => setIsEditing(false)}>Отмена</button>
                            <button type="submit" className="btn btn-primary">Сохранить</button>
                        </div>
                    </form>
                    </div>
                </div>
            )}

            <div className="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Сотрудник</th>
                            <th>Тех. роль / Грейд</th>
                            <th>Отдел</th>
                            <th>ERP роль</th>
                            <th>Ставка</th>
                            <th>Загрузка по проектам</th>
                            <th style={{ width: '100px' }}>Действия</th>
                        </tr>
                    </thead>
                    <tbody>
                        {employees.map(emp => {
                            const projectLoad = getEmployeeProjectLoad(emp);
                            const totalLoad = projectLoad.reduce((acc, curr) => acc + (curr.load || 0), 0);
                            const loadColor = totalLoad > 100 ? 'badge-red' : (totalLoad === 100 ? 'badge-green' : 'badge-yellow');

                            return (
                                <tr key={emp.id}>
                                    <td>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                            <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: 'var(--bg-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                                                <User size={16} />
                                            </div>
                                            <span style={{ fontWeight: '500' }}>{getEmployeeName(emp)}</span>
                                            {emp.kaitenUserId != null && (
                                                <span
                                                    title={`Сопоставлен с пользователем Kaiten #${emp.kaitenUserId}`}
                                                    style={{ fontSize: '0.65rem', color: FACT_COLOR, border: `1px solid ${FACT_COLOR}`, borderRadius: '4px', padding: '0 4px' }}
                                                >Kaiten</span>
                                            )}
                                        </div>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                                            <span>{getEmployeeRole(emp)}</span>
                                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{getEmployeeGrade(emp)}</span>
                                        </div>
                                    </td>
                                    <td>{getEmployeeDept(emp)}</td>
                                    <td>{getEmployeeErpRole(emp)}</td>
                                    <td>
                                        <span className="badge badge-blue">{emp.rate || 100}%</span>
                                    </td>
                                    <td>
                                        <div style={{ marginBottom: '0.5rem' }}>
                                            <span className={`badge ${loadColor}`}>Общая: {totalLoad}%</span>
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', fontSize: '0.8rem' }}>
                                            {projectLoad.length === 0 ? (
                                                <span style={{ color: 'var(--text-secondary)' }}>Не назначен</span>
                                            ) : (
                                                projectLoad.map((load, idx) => (
                                                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', width: '200px' }}>
                                                        <span style={{ color: 'var(--text-secondary)' }}>{load.projectName || getProjectName(load.projectId)}:</span>
                                                        <span>{load.load}%</span>
                                                    </div>
                                                ))
                                            )}
                                        </div>
                                    </td>
                                    <td>
                                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                                            {isAdmin && (
                                                <>
                                                    <button className="btn btn-secondary" style={{ padding: '0.25rem' }} onClick={() => startEdit(emp)} title="Редактировать">
                                                        <Edit2 size={16} />
                                                    </button>
                                                    <button className="btn btn-secondary" style={{ padding: '0.25rem', color: 'var(--danger)' }} onClick={() => handleDelete(emp.id)} title="Удалить">
                                                        <Trash2 size={16} />
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default Employees;
