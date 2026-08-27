import React, { useState, useEffect, useCallback } from 'react';
import {
    Upload, FileDown, CheckCircle, AlertCircle, Loader2, ShieldCheck,
    Users as UsersIcon, ScrollText, Plus, Pencil, Trash2, X, RefreshCw,
} from 'lucide-react';
import { adminApi, SystemRole } from '../api/client';
import { ROLE_LABELS } from '../context/AuthContext';

// ===== Ролевая модель: описания для селекта роли =====
const ROLE_OPTIONS: { value: SystemRole; label: string; hint: string }[] = [
    { value: 'ADMIN', label: 'Администратор', hint: 'Может всё' },
    { value: 'MP', label: 'МП', hint: 'Редактирование данных проекта' },
    { value: 'RIP', label: 'РИП', hint: 'Редактирование загрузки сотрудников и ВБС' },
    { value: 'GIP', label: 'ГИП', hint: 'Редактирование только ВБС' },
    { value: 'USER', label: 'Наблюдатель', hint: 'Только просмотр' },
];

// ===== Словари журнала действий =====
const ACTION_LABELS: Record<string, string> = {
    AUTH_LOGIN: 'Вход в систему',
    AUTH_LOGIN_FAILED: 'Неудачный вход',
    PROJECT_CREATE: 'Создание проекта',
    PROJECT_UPDATE: 'Изменение проекта',
    PROJECT_DELETE: 'Удаление проекта',
    STAGE_CREATE: 'Создание этапа',
    STAGE_UPDATE: 'Изменение этапа',
    STAGE_DELETE: 'Удаление этапа',
    DEPARTMENT_CREATE: 'Создание отдела',
    DEPARTMENT_UPDATE: 'Изменение отдела',
    DEPARTMENT_DELETE: 'Удаление отдела',
    EPIC_CREATE: 'Создание эпика',
    EPIC_UPDATE: 'Изменение эпика',
    EPIC_DELETE: 'Удаление эпика',
    TASK_CREATE: 'Создание задачи',
    TASK_UPDATE: 'Изменение задачи',
    TASK_DELETE: 'Удаление задачи',
    ALLOCATION_UPSERT: 'Изменение загрузки сотрудника',
    ALLOCATION_DELETE: 'Удаление загрузки сотрудника',
    EMPLOYEE_CREATE: 'Добавление сотрудника',
    EMPLOYEE_UPDATE: 'Изменение сотрудника',
    EMPLOYEE_DELETE: 'Удаление сотрудника',
    IMPORT_STAFF: 'Импорт сотрудников из Excel',
    IMPORT_WBS: 'Импорт ВБС из Excel',
    WBS_VERSION_CREATE: 'Сохранение версии ВБС',
    WBS_VERSION_RESTORE: 'Применение версии ВБС',
    USER_CREATE: 'Создание пользователя',
    USER_UPDATE: 'Изменение пользователя',
    USER_DELETE: 'Удаление пользователя',
};

const ENTITY_LABELS: Record<string, string> = {
    project: 'Проект',
    stage: 'Этап',
    department: 'Отдел',
    epic: 'Эпик',
    task: 'Задача',
    allocation: 'Загрузка',
    employee: 'Сотрудник',
    user: 'Пользователь',
    wbs_version: 'Версия ВБС',
};

const fmtDate = (iso: string) => new Date(iso).toLocaleString('ru-RU');

const inputStyle: React.CSSProperties = {
    padding: '0.6rem 0.75rem',
    borderRadius: '8px',
    border: '1px solid var(--border-color)',
    backgroundColor: 'var(--bg-tertiary)',
    color: 'var(--text-primary)',
    fontSize: '0.9rem',
    outline: 'none',
    flex: 1,
};

const cardStyle: React.CSSProperties = {
    backgroundColor: 'var(--bg-secondary)',
    borderRadius: '16px',
    padding: '2rem',
    border: '1px solid var(--border-color)',
    boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)'
};

// ==================== Раздел «Импорт сотрудников» ====================
const ImportSection = () => {
    const [file, setFile] = useState(null);
    const [isUploading, setIsUploading] = useState(false);
    const [result, setResult] = useState(null);
    const [error, setError] = useState(null);

    const handleFileChange = (e) => {
        setFile(e.target.files[0]);
        setResult(null);
        setError(null);
    };

    const handleImport = async () => {
        if (!file) return;

        setIsUploading(true);
        setError(null);
        setResult(null);

        try {
            const res = await adminApi.importStaff(file);
            setResult(res.results);
            setFile(null);
            // Reset file input
            const input = document.getElementById('staff-import-input');
            if (input) input.value = '';
        } catch (err) {
            setError(err.response?.data?.error || 'Произошла ошибка при импорте');
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <section style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1.5rem' }}>
                <div style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '12px',
                    backgroundColor: 'rgba(59, 130, 246, 0.1)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent-primary)'
                }}>
                    <Upload size={24} />
                </div>
                <div>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: '700' }}>Импорт сотрудников</h2>
                    <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Загрузите .xlsx файл согласно шаблону (лист "Команда")</p>
                </div>
            </div>

            <div style={{
                border: '2px dashed var(--border-color)',
                borderRadius: '12px',
                padding: '2rem',
                textAlign: 'center',
                marginBottom: '1.5rem',
                backgroundColor: 'var(--bg-tertiary)',
                transition: 'all 0.2s'
            }}>
                <input
                    type="file"
                    id="staff-import-input"
                    accept=".xlsx"
                    onChange={handleFileChange}
                    style={{ display: 'none' }}
                />
                <label
                    htmlFor="staff-import-input"
                    style={{
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '0.75rem'
                    }}
                >
                    {file ? (
                        <>
                            <div style={{ color: 'var(--accent-primary)', fontWeight: '600' }}>{file.name}</div>
                            <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Нажмите, чтобы выбрать другой файл</span>
                        </>
                    ) : (
                        <>
                            <Upload size={32} style={{ color: 'var(--text-tertiary)' }} />
                            <span style={{ fontWeight: '500' }}>Выберите файл или перетащите его сюда</span>
                            <span style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Поддерживаются файлы XLSX (лист "Команда")</span>
                        </>
                    )}
                </label>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '1rem' }}>
                <button
                    onClick={handleImport}
                    disabled={!file || isUploading}
                    style={{
                        padding: '0.75rem 1.5rem',
                        backgroundColor: !file || isUploading ? 'var(--border-color)' : 'var(--accent-primary)',
                        color: 'white',
                        borderRadius: '8px',
                        border: 'none',
                        fontWeight: '600',
                        cursor: (!file || isUploading) ? 'not-allowed' : 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        transition: 'all 0.2s'
                    }}
                >
                    {isUploading ? (
                        <>
                            <Loader2 size={18} className="animate-spin" />
                            Импортирую...
                        </>
                    ) : (
                        <>
                            <FileDown size={18} />
                            Начать импорт
                        </>
                    )}
                </button>
            </div>

            {error && (
                <div style={{
                    marginTop: '1.5rem',
                    padding: '1rem',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    borderRadius: '8px',
                    color: '#ef4444',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem'
                }}>
                    <AlertCircle size={20} />
                    <span>{error}</span>
                </div>
            )}

            {result && (
                <div style={{
                    marginTop: '1.5rem',
                    padding: '1.5rem',
                    backgroundColor: 'rgba(34, 197, 94, 0.05)',
                    border: '1px solid rgba(34, 197, 94, 0.1)',
                    borderRadius: '8px'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: '#22c55e', marginBottom: '1rem' }}>
                        <CheckCircle size={20} />
                        <span style={{ fontWeight: '700' }}>Импорт успешно завершен</span>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '1rem' }}>
                        <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Отделов добавлено</div>
                            <div style={{ fontSize: '1.25rem', fontWeight: '700' }}>{result.departmentsCreated}</div>
                        </div>
                        <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>ERP ролей создано</div>
                            <div style={{ fontSize: '1.25rem', fontWeight: '700' }}>{result.erpRolesCreated}</div>
                        </div>
                        <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Тех. ролей создано</div>
                            <div style={{ fontSize: '1.25rem', fontWeight: '700' }}>{result.techRolesCreated}</div>
                        </div>
                        <div style={{ padding: '0.75rem', backgroundColor: 'var(--bg-secondary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>Сотрудников добавлено</div>
                            <div style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--accent-primary)' }}>{result.employeesCreated}</div>
                        </div>
                    </div>
                    {result.errors.length > 0 && (
                        <div style={{ marginTop: '1rem' }}>
                            <div style={{ fontSize: '0.875rem', fontWeight: '600', marginBottom: '0.5rem', color: '#ef4444' }}>Ошибки в строках:</div>
                            <ul style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', paddingLeft: '1.25rem' }}>
                                {result.errors.map((err, idx) => <li key={idx}>{err}</li>)}
                            </ul>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
};

// ==================== Раздел «Пользователи» ====================
interface UserFormState {
    id?: string;
    login: string;
    password: string;
    role: SystemRole;
}

const emptyForm: UserFormState = { login: '', password: '', role: 'USER' };

const UsersSection = () => {
    const [users, setUsers] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [form, setForm] = useState<UserFormState | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    const loadUsers = async () => {
        setIsLoading(true);
        try {
            setUsers(await adminApi.getUsers());
            setError(null);
        } catch (err: any) {
            setError(err.response?.data?.error || 'Ошибка загрузки пользователей');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => { loadUsers(); }, []);

    const handleSave = async () => {
        if (!form || !form.login.trim() || (!form.id && !form.password)) return;
        setIsSaving(true);
        try {
            if (form.id) {
                await adminApi.updateUser(form.id, {
                    login: form.login,
                    password: form.password || undefined,
                    role: form.role,
                });
            } else {
                await adminApi.createUser({ login: form.login, password: form.password, role: form.role });
            }
            setForm(null);
            await loadUsers();
        } catch (err: any) {
            setError(err.response?.data?.error || 'Ошибка сохранения пользователя');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (u: any) => {
        if (!window.confirm(`Удалить пользователя "${u.login}"?`)) return;
        try {
            await adminApi.deleteUser(u.id);
            await loadUsers();
        } catch (err: any) {
            setError(err.response?.data?.error || 'Ошибка удаления пользователя');
        }
    };

    return (
        <section style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{
                        width: '48px', height: '48px', borderRadius: '12px',
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: 'var(--accent-primary)'
                    }}>
                        <UsersIcon size={24} />
                    </div>
                    <div>
                        <h2 style={{ fontSize: '1.25rem', fontWeight: '700' }}>Пользователи системы</h2>
                        <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Роли: Администратор — всё, МП — данные проекта, РИП — загрузка и ВБС, ГИП — только ВБС</p>
                    </div>
                </div>
                <button
                    onClick={() => setForm(emptyForm)}
                    style={{
                        padding: '0.6rem 1.1rem',
                        backgroundColor: 'var(--accent-primary)',
                        color: 'white',
                        borderRadius: '8px',
                        border: 'none',
                        fontWeight: '600',
                        cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                    }}
                >
                    <Plus size={16} /> Добавить
                </button>
            </div>

            {error && (
                <div style={{
                    padding: '0.85rem', marginBottom: '1rem',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    borderRadius: '8px', color: '#ef4444',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem'
                }}>
                    <span>{error}</span>
                    <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444' }}><X size={16} /></button>
                </div>
            )}

            {isLoading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                    <Loader2 className="animate-spin" />
                </div>
            ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
                    <thead>
                        <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                            <th style={{ padding: '0.65rem 0.75rem' }}>Логин</th>
                            <th style={{ padding: '0.65rem 0.75rem' }}>Роль</th>
                            <th style={{ padding: '0.65rem 0.75rem' }}>Права</th>
                            <th style={{ padding: '0.65rem 0.75rem', width: '110px' }}></th>
                        </tr>
                    </thead>
                    <tbody>
                        {users.map(u => (
                            <tr key={u.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                <td style={{ padding: '0.7rem 0.75rem', fontWeight: 600 }}>{u.login}</td>
                                <td style={{ padding: '0.7rem 0.75rem' }}>
                                    <span style={{
                                        padding: '0.2rem 0.65rem', borderRadius: '999px', fontSize: '0.78rem', fontWeight: 600,
                                        backgroundColor: u.role === 'ADMIN' ? 'rgba(239, 68, 68, 0.12)' : u.role === 'USER' ? 'rgba(148, 163, 184, 0.15)' : 'rgba(59, 130, 246, 0.12)',
                                        color: u.role === 'ADMIN' ? '#ef4444' : u.role === 'USER' ? 'var(--text-secondary)' : 'var(--accent-primary)',
                                    }}>
                                        {ROLE_LABELS[u.role] ?? u.role}
                                    </span>
                                </td>
                                <td style={{ padding: '0.7rem 0.75rem', color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                                    {(ROLE_OPTIONS.find(r => r.value === u.role) ?? ROLE_OPTIONS[4]).hint}
                                    {(u.isSuperadmin || u.role === 'ADMIN') && u.role !== 'ADMIN' ? ' + legacy superadmin' : ''}
                                </td>
                                <td style={{ padding: '0.7rem 0.75rem', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                    <button
                                        onClick={() => setForm({ id: u.id, login: u.login, password: '', role: u.role })}
                                        title="Редактировать"
                                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-primary)', padding: '0.3rem' }}
                                    >
                                        <Pencil size={16} />
                                    </button>
                                    <button
                                        onClick={() => handleDelete(u)}
                                        title="Удалить"
                                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--accent-danger, #ef4444)', padding: '0.3rem' }}
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {users.length === 0 && (
                            <tr><td colSpan={4} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Пользователи не найдены</td></tr>
                        )}
                    </tbody>
                </table>
            )}

            {/* Модальное окно создания / редактирования */}
            {form && (
                <div style={{
                    position: 'fixed', inset: 0, zIndex: 200,
                    backgroundColor: 'rgba(0,0,0,0.45)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem',
                }} onMouseDown={(e) => { if (e.target === e.currentTarget) setForm(null); }}>
                    <div style={{ ...cardStyle, maxWidth: '480px', width: '100%', padding: '1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
                            <h3 style={{ fontSize: '1.1rem', fontWeight: '700' }}>{form.id ? 'Изменить пользователя' : 'Новый пользователь'}</h3>
                            <button onClick={() => setForm(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}><X size={18} /></button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.85rem', fontWeight: 600 }}>
                                Логин
                                <input
                                    value={form.login}
                                    onChange={(e) => setForm({ ...form, login: e.target.value })}
                                    style={{ ...inputStyle, fontWeight: 400 }}
                                    placeholder="ivanov"
                                />
                            </label>

                            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.85rem', fontWeight: 600 }}>
                                Пароль {form.id ? '(оставьте пустым, чтобы не менять)' : ''}
                                <input
                                    type="password"
                                    value={form.password}
                                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                                    style={{ ...inputStyle, fontWeight: 400 }}
                                    placeholder={form.id ? '••••••••' : 'Введите пароль'}
                                />
                            </label>

                            <label style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.85rem', fontWeight: 600 }}>
                                Роль
                                <select
                                    value={form.role}
                                    onChange={(e) => setForm({ ...form, role: e.target.value as SystemRole })}
                                    style={{ ...inputStyle, fontWeight: 400 }}
                                >
                                    {ROLE_OPTIONS.map(r => (
                                        <option key={r.value} value={r.value}>{r.label} — {r.hint}</option>
                                    ))}
                                </select>
                            </label>
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                            <button
                                onClick={() => setForm(null)}
                                style={{ padding: '0.6rem 1.1rem', background: 'transparent', border: '1px solid var(--border-color)', borderRadius: '8px', color: 'var(--text-secondary)', cursor: 'pointer', fontWeight: 600 }}
                            >
                                Отмена
                            </button>
                            <button
                                onClick={handleSave}
                                disabled={isSaving || !form.login.trim() || (!form.id && !form.password)}
                                style={{
                                    padding: '0.6rem 1.1rem',
                                    backgroundColor: isSaving || !form.login.trim() || (!form.id && !form.password) ? 'var(--border-color)' : 'var(--accent-primary)',
                                    color: 'white', borderRadius: '8px', border: 'none', fontWeight: '600', cursor: 'pointer',
                                    display: 'flex', alignItems: 'center', gap: '0.5rem',
                                }}
                            >
                                {isSaving && <Loader2 size={14} className="animate-spin" />} Сохранить
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </section>
    );
};

// ==================== Раздел «Журнал действий» ====================
const PAGE_SIZE = 50;

const AuditSection = () => {
    const [items, setItems] = useState<any[]>([]);
    const [total, setTotal] = useState(0);
    const [page, setPage] = useState(1);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [filters, setFilters] = useState({ userId: '', action: '', entityType: '', dateFrom: '', dateTo: '' });

    const loadLogs = useCallback(async (p = page) => {
        setIsLoading(true);
        try {
            const res = await adminApi.getAuditLogs({
                page: p,
                limit: PAGE_SIZE,
                userId: filters.userId || undefined,
                action: filters.action || undefined,
                entityType: filters.entityType || undefined,
                dateFrom: filters.dateFrom || undefined,
                dateTo: filters.dateTo || undefined,
            });
            setItems(res.items);
            setTotal(res.total);
            setError(null);
        } catch (err: any) {
            setError(err.response?.data?.error || 'Ошибка загрузки журнала');
        } finally {
            setIsLoading(false);
        }
    }, [page, filters]);

    useEffect(() => { loadLogs(page); }, [page]);

    const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const hasActiveFilters = Object.values(filters).some(Boolean);

    const applyFilters = () => {
        setPage(1);
        loadLogs(1);
    };

    const resetFilters = () => {
        setFilters({ userId: '', action: '', entityType: '', dateFrom: '', dateTo: '' });
        setPage(1);
        setTimeout(() => loadLogs(1), 0);
    };

    return (
        <section style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div style={{
                        width: '48px', height: '48px', borderRadius: '12px',
                        backgroundColor: 'rgba(59, 130, 246, 0.1)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        color: 'var(--accent-primary)'
                    }}>
                        <ScrollText size={24} />
                    </div>
                    <div>
                        <h2 style={{ fontSize: '1.25rem', fontWeight: '700' }}>Журнал действий пользователей</h2>
                        <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>Всего записей: {total}</p>
                    </div>
                </div>
                <button
                    onClick={() => loadLogs()}
                    title="Обновить"
                    style={{
                        padding: '0.55rem 0.9rem', background: 'transparent',
                        border: '1px solid var(--border-color)', borderRadius: '8px',
                        color: 'var(--text-secondary)', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', gap: '0.5rem',
                    }}
                >
                    <RefreshCw size={15} /> Обновить
                </button>
            </div>

            {/* Фильтры */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <input
                    placeholder="ID пользователя"
                    value={filters.userId}
                    onChange={(e) => setFilters({ ...filters, userId: e.target.value })}
                    style={{ ...inputStyle, maxWidth: '220px', flex: '1 1 140px' }}
                />
                <select
                    value={filters.action}
                    onChange={(e) => setFilters({ ...filters, action: e.target.value })}
                    style={{ ...inputStyle, maxWidth: '260px', flex: '1 1 180px' }}
                >
                    <option value="">Все действия</option>
                    {Object.entries(ACTION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <select
                    value={filters.entityType}
                    onChange={(e) => setFilters({ ...filters, entityType: e.target.value })}
                    style={{ ...inputStyle, maxWidth: '200px', flex: '1 1 160px' }}
                >
                    <option value="">Все объекты</option>
                    {Object.entries(ENTITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input
                    type="date"
                    value={filters.dateFrom}
                    onChange={(e) => setFilters({ ...filters, dateFrom: e.target.value })}
                    style={{ ...inputStyle, maxWidth: '170px', flex: '1 1 140px' }}
                    title="Дата с"
                />
                <input
                    type="date"
                    value={filters.dateTo}
                    onChange={(e) => setFilters({ ...filters, dateTo: e.target.value })}
                    style={{ ...inputStyle, maxWidth: '170px', flex: '1 1 140px' }}
                    title="Дата по"
                />
                <button
                    onClick={applyFilters}
                    style={{
                        padding: '0.55rem 1rem', backgroundColor: 'var(--accent-primary)',
                        color: 'white', borderRadius: '8px', border: 'none', fontWeight: 600, cursor: 'pointer',
                    }}
                >
                    Применить
                </button>
                {hasActiveFilters && (
                    <button
                        onClick={resetFilters}
                        style={{
                            padding: '0.55rem 1rem', background: 'transparent',
                            border: '1px solid var(--border-color)', borderRadius: '8px',
                            color: 'var(--text-secondary)', cursor: 'pointer',
                        }}
                    >
                        Сбросить
                    </button>
                )}
            </div>

            {error && (
                <div style={{
                    padding: '0.85rem', marginBottom: '1rem',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    borderRadius: '8px', color: '#ef4444',
                }}>
                    {error}
                </div>
            )}

            {isLoading ? (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '2rem', color: 'var(--text-secondary)' }}>
                    <Loader2 className="animate-spin" />
                </div>
            ) : (
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                        <thead>
                            <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                                <th style={{ padding: '0.6rem 0.6rem', whiteSpace: 'nowrap' }}>Время</th>
                                <th style={{ padding: '0.6rem 0.6rem' }}>Пользователь</th>
                                <th style={{ padding: '0.6rem 0.6rem' }}>Действие</th>
                                <th style={{ padding: '0.6rem 0.6rem' }}>Объект</th>
                                <th style={{ padding: '0.6rem 0.6rem' }}>Детали</th>
                            </tr>
                        </thead>
                        <tbody>
                            {items.map(log => (
                                <tr key={log.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                    <td style={{ padding: '0.55rem 0.6rem', whiteSpace: 'nowrap', color: 'var(--text-secondary)' }}>{fmtDate(log.createdAt)}</td>
                                    <td style={{ padding: '0.55rem 0.6rem', fontWeight: 600 }}>{log.userLogin ?? log.userId ?? '—'}</td>
                                    <td style={{ padding: '0.55rem 0.6rem' }}>
                                        <span style={{
                                            padding: '0.18rem 0.55rem', borderRadius: '6px', fontSize: '0.78rem', fontWeight: 600,
                                            backgroundColor: log.action.includes('DELETE') || log.action === 'AUTH_LOGIN_FAILED' ? 'rgba(239, 68, 68, 0.1)'
                                                : log.action === 'AUTH_LOGIN' ? 'rgba(34, 197, 94, 0.08)'
                                                : 'rgba(59, 130, 246, 0.09)',
                                            color: log.action.includes('DELETE') || log.action === 'AUTH_LOGIN_FAILED' ? '#ef4444'
                                                : log.action === 'AUTH_LOGIN' ? '#22c55e'
                                                : 'var(--accent-primary)',
                                        }}>
                                            {ACTION_LABELS[log.action] ?? log.action}
                                        </span>
                                    </td>
                                    <td style={{ padding: '0.55rem 0.6rem', color: 'var(--text-secondary)' }}>
                                        {log.entityType ? `${ENTITY_LABELS[log.entityType] ?? log.entityType}${log.entityId ? ` · ${log.entityId.slice(0, 8)}…` : ''}` : '—'}
                                    </td>
                                    <td style={{ padding: '0.55rem 0.6rem', color: 'var(--text-secondary)', maxWidth: '320px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {log.details ? JSON.stringify(log.details) : '—'}
                                        {log.ip ? <span style={{ opacity: 0.6 }}> · IP {log.ip}</span> : null}
                                    </td>
                                </tr>
                            ))}
                            {items.length === 0 && (
                                <tr><td colSpan={5} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Записей нет</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* Пагинация */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                <button
                    disabled={page <= 1}
                    onClick={() => setPage(p => p - 1)}
                    style={{
                        padding: '0.45rem 0.9rem', border: '1px solid var(--border-color)', borderRadius: '8px',
                        background: 'transparent', color: page <= 1 ? 'var(--text-tertiary)' : 'var(--text-primary)',
                        cursor: page <= 1 ? 'not-allowed' : 'pointer', fontWeight: 600,
                    }}
                >
                    ← Назад
                </button>
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Стр. {page} из {totalPages}</span>
                <button
                    disabled={page >= totalPages}
                    onClick={() => setPage(p => p + 1)}
                    style={{
                        padding: '0.45rem 0.9rem', border: '1px solid var(--border-color)', borderRadius: '8px',
                        background: 'transparent', color: page >= totalPages ? 'var(--text-tertiary)' : 'var(--text-primary)',
                        cursor: page >= totalPages ? 'not-allowed' : 'pointer', fontWeight: 600,
                    }}
                >
                    Вперёд →
                </button>
            </div>
        </section>
    );
};

// ==================== Страница ====================
type TabKey = 'users' | 'audit' | 'import';

const TABS: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'users', label: 'Пользователи', icon: <UsersIcon size={16} /> },
    { key: 'audit', label: 'Журнал действий', icon: <ScrollText size={16} /> },
    { key: 'import', label: 'Импорт сотрудников', icon: <Upload size={16} /> },
];

const Admin = () => {
    const [tab, setTab] = useState<TabKey>('users');

    return (
        <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
            <div style={{ marginBottom: '1.5rem' }}>
                <h1 style={{ fontSize: '2rem', fontWeight: '800', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <ShieldCheck size={32} color="var(--accent-primary)" />
                    Администрирование
                </h1>
                <p style={{ color: 'var(--text-secondary)' }}>Пользователи, журнал действий и импорт данных</p>
            </div>

            {/* Табы */}
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                {TABS.map(t => (
                    <button
                        key={t.key}
                        onClick={() => setTab(t.key)}
                        style={{
                            display: 'flex', alignItems: 'center', gap: '0.5rem',
                            padding: '0.6rem 1.1rem',
                            borderRadius: '10px',
                            border: `1px solid ${tab === t.key ? 'var(--accent-primary)' : 'var(--border-color)'}`,
                            backgroundColor: tab === t.key ? 'var(--accent-primary)' : 'var(--bg-secondary)',
                            color: tab === t.key ? 'white' : 'var(--text-secondary)',
                            fontWeight: 600, cursor: 'pointer', transition: 'all 0.2s',
                        }}
                    >
                        {t.icon} {t.label}
                    </button>
                ))}
            </div>

            {tab === 'users' && <UsersSection />}
            {tab === 'audit' && <AuditSection />}
            {tab === 'import' && <ImportSection />}
        </div>
    );
};

export default Admin;
