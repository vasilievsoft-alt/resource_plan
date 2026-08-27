
import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { useData } from '../context/DataContext';
import { useAuth } from '../context/AuthContext';
import { startOfMonth, endOfMonth, eachMonthOfInterval, addMonths, format, differenceInCalendarDays, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Plus, ChevronDown, ChevronRight, ChevronLeft, Loader, Info, Link2, AlertTriangle, Trash2, RefreshCw, Clock } from 'lucide-react';
import { allocationsApi, kaitenApi } from '../api/client';

// Цвет для фактических часов (Kaiten)
const FACT_COLOR = '#f59e0b';

const Departments = () => {
    const { departments, employees, projects, tasks, updateEmployee, isLoading, useApi, loadEmployees } = useData();
    // Ролевая модель: загрузку сотрудников редактируют РИП и админ (+ manage_allocations доступ к отделу)
    const { canEditAllocations, hasDepartmentAccess } = useAuth();
    const [selectedDeptId, setSelectedDeptId] = useState(departments[0]?.id);
    const [expandedEmployees, setExpandedEmployees] = useState({});
    const [isUpdating, setIsUpdating] = useState(false);
    const [planningHorizon, setPlanningHorizon] = useState(6); // 3, 6, 12, 24
    const canEditLoadHere = canEditAllocations || hasDepartmentAccess(selectedDeptId, 'manage_allocations');

    // --- Kaiten integration state ---
    const [monthOffset, setMonthOffset] = useState(0); // ретроспектива: сдвиг окна месяцев назад (< 0)
    const [kaitenSettings, setKaitenSettings] = useState({ enabled: false });
    const [spentData, setSpentData] = useState({ employees: {}, lastSyncedAt: null });
    const [kaitenSyncing, setKaitenSyncing] = useState(false);

    useEffect(() => {
        kaitenApi.getSettings().then(setKaitenSettings).catch(() => {});
    }, []);

    // Date Range (с учётом ретроспективного сдвига)
    const months = useMemo(() => eachMonthOfInterval({
        start: startOfMonth(addMonths(new Date(), monthOffset)),
        end: endOfMonth(addMonths(new Date(), monthOffset + planningHorizon - 1))
    }), [planningHorizon, monthOffset]);

    const monthsKey = useMemo(() => ({
        from: format(months[0], 'yyyy-MM'),
        to: format(months[months.length - 1], 'yyyy-MM'),
    }), [months]);

    // Загрузка фактических часов (Kaiten) по отделу за видимый период
    const loadSpentSummary = useCallback(async () => {
        if (!useApi || !selectedDeptId) return;
        try {
            const data = await kaitenApi.getSpentSummary({
                departmentId: selectedDeptId,
                from: monthsKey.from,
                to: monthsKey.to,
            });
            setSpentData({ employees: data.employees || {}, lastSyncedAt: data.lastSyncedAt || null });
        } catch {
            setSpentData({ employees: {}, lastSyncedAt: null });
        }
    }, [useApi, selectedDeptId, monthsKey]);

    useEffect(() => {
        loadSpentSummary();
    }, [loadSpentSummary]);

    // Ключ месяца для сводки Kaiten: "YYYY-MM" (формат ключей бэкенда)
    const monthKeyOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

    const getSpentTotal = (empId, m) =>
        spentData.employees?.[empId]?.total?.[monthKeyOf(m)] || 0;

    const getSpentByProject = (empId, projectId, m) =>
        spentData.employees?.[empId]?.projects?.[projectId]?.months?.[monthKeyOf(m)] || 0;

    // Подсказка со списком задач (включая дочерние карты Kaiten) и часами за месяц
    const getSpentTasksTooltip = (empId, projectId, m) => {
        const proj = spentData.employees?.[empId]?.projects?.[projectId];
        if (!proj) return '';
        const key = monthKeyOf(m);
        return (proj.tasks || [])
            .filter(t => t.months?.[key])
            .map(t => `${t.title}: ${t.months[key]} ч`)
            .join('\n');
    };

    const handleKaitenSync = async () => {
        if (!kaitenSettings.enabled) {
            alert('Kaiten не настроен на сервере (KAITEN_URL / KAITEN_API_TOKEN)');
            return;
        }
        setKaitenSyncing(true);
        try {
            const res = await kaitenApi.sync({});
            let msg = `Синхронизация завершена.\nЗадач со ссылкой на Kaiten: ${res.tasksTotal}\nКарточек обработано: ${res.cardsProcessed}\nЗаписей времени получено: ${res.logsSaved}`;
            if (res.unmatchedLogs > 0) {
                msg += `\n\nНе сопоставлено с сотрудниками записей: ${res.unmatchedLogs}.\nЗадайте соответствие сотрудник ↔ пользователь Kaiten в справочнике сотрудников.`;
            }
            if (res.errors?.length > 0) {
                msg += `\n\nОшибки (${res.errors.length}):\n` + res.errors.slice(0, 5).join('\n');
            }
            alert(msg);
            await loadSpentSummary();
        } catch (err) {
            alert('Ошибка синхронизации: ' + (err.response?.data?.message || err.message));
        } finally {
            setKaitenSyncing(false);
        }
    };

    // Loading state
    if (isLoading) {
        return (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '50vh' }}>
                <Loader size={32} className="spin" />
                <span style={{ marginLeft: '1rem' }}>Загрузка данных...</span>
            </div>
        );
    }

    const selectedDept = departments.find(d => d.id === selectedDeptId);

    // Filter employees by department
    const deptEmployees = employees.filter(e => {
        const empDeptId = e.departmentId || e.department;
        return empDeptId === selectedDeptId;
    });

    // --- Logic: Calculate WBS Hours (Required Load) per project ---
    // Returns { projectId: hours } for the given employee and month
    const calculateRequiredHoursByProject = (empId, monthStart) => {
        const monthEnd = endOfMonth(monthStart);
        const projectHours = {}; // { projectId: hours }

        tasks.forEach(task => {
            // Find assignment for this employee
            const assignment = task.assignments?.find(a => a.employeeId === empId);
            if (!assignment) return;

            // Find role estimate for the assigned role
            let roleEstimateHours = 0;
            if (task.roleDetails && Array.isArray(task.roleDetails)) {
                const estimate = task.roleDetails.find(r => r.roleId === assignment.roleId);
                roleEstimateHours = estimate ? estimate.hoursEstimate : 0;
            }

            if (roleEstimateHours === 0) return;

            // Dates
            const startStr = task.startDate || task.dates?.start;
            const releaseStr = task.releaseDate || task.dates?.release;
            if (!startStr || !releaseStr) return;

            const start = parseISO(startStr);
            const end = parseISO(releaseStr);

            // Check overlap with this month
            if (start > monthEnd || end < monthStart) return;

            const overlapStart = start < monthStart ? monthStart : start;
            const overlapEnd = end > monthEnd ? monthEnd : end;

            // Using calendar days for simpler and more predictable distribution
            const taskDurationDays = Math.max(1, differenceInCalendarDays(end, start) + 1);
            const overlapDays = Math.max(1, differenceInCalendarDays(overlapEnd, overlapStart) + 1);

            // Hours for this month: (Total Hours / Total Days) * Overlap Days * (Assignment % / 100)
            const hoursForMonth = (roleEstimateHours / taskDurationDays) * overlapDays * (assignment.percentage / 100);

            if (hoursForMonth > 0) {
                const projId = task.projectId;
                projectHours[projId] = (projectHours[projId] || 0) + hoursForMonth;
            }
        });

        // Round values
        Object.keys(projectHours).forEach(pid => {
            projectHours[pid] = Math.round(projectHours[pid]);
        });

        return projectHours;
    };

    // Total required hours for employee in a month (sum of all projects)
    const calculateRequiredHours = (empId, monthStart) => {
        const byProject = calculateRequiredHoursByProject(empId, monthStart);
        return Object.values(byProject).reduce((sum, h) => sum + h, 0);
    };

    // --- Logic: Get Allocated Hours (Actual Plan) ---
    const getAllocatedHours = (emp, monthDate) => {
        // Find allocation for specific year/month
        const year = monthDate.getFullYear();
        const month = monthDate.getMonth() + 1;

        if (useApi) {
            // API allocations are flattened in emp.allocations
            if (!emp.allocations) return {};

            // We need to return a map of { projectId: hours }
            const monthlyAllocations = emp.allocations.filter(a => a.year === year && a.month === month);
            const projectMap = {};
            monthlyAllocations.forEach(a => {
                projectMap[a.projectId] = a.hours || 0;
            });
            return projectMap;
        } else {
            return {};
        }
    };

    // --- Handlers ---
    const toggleExpand = (empId) => {
        setExpandedEmployees(prev => ({ ...prev, [empId]: !prev[empId] }));
    };

    const handleHourChange = async (empId, projectId, monthDate, val) => {
        if (!useApi) return;
        const hours = parseInt(val) || 0;
        const year = monthDate.getFullYear();
        const month = monthDate.getMonth() + 1;

        setIsUpdating(true);
        try {
            await allocationsApi.upsert({
                employeeId: empId,
                projectId,
                year,
                month,
                hours
            });
            await loadEmployees(); // Refresh data
        } catch (err) {
            console.error(err);
            alert('Ошибка при сохранении часов');
        } finally {
            setIsUpdating(false);
        }
    };

    const addProjectToEmp = async (empId, projectId) => {
        // Create a 0-hour allocation for the current month so it appears
        const now = new Date();
        await handleHourChange(empId, projectId, now, 0);
    };

    const getEmployeeProjects = (emp) => {
        const projectIds = new Set();

        // Add projects from task assignments (auto-appear if assigned to any task)
        tasks.forEach(task => {
            const hasAssignment = task.assignments?.some(a => a.employeeId === emp.id);
            if (hasAssignment && task.projectId) {
                projectIds.add(task.projectId);
            }
        });

        // Also add projects from existing allocations (manually added)
        if (emp.allocations) {
            emp.allocations.forEach(a => projectIds.add(a.projectId));
        }

        return Array.from(projectIds).map(pid => {
            const proj = projects.find(p => p.id === pid);
            // Check if this project comes from WBS tasks
            const hasWbsTasks = tasks.some(t => t.projectId === pid && t.assignments?.some(a => a.employeeId === emp.id));
            return {
                id: pid,
                name: proj?.name || 'Unknown Project',
                isWbs: hasWbsTasks
            };
        });
    };

    const handleDeleteProject = async (empId, projectId, isWbs) => {
        if (isWbs) {
            alert('Невозможно удалить проект, так как у сотрудника есть назначенные задачи в WBS. Удалите задачи сотрудника из WBS проекта перед удалением.');
            return;
        }

        if (!confirm('Удалить проект у сотрудника? Это очистит все ручные аллокации (часы) для этого проекта.')) return;

        setIsUpdating(true);
        try {
            // Effectively remove allocations by setting them to 0 or deleting them via API if supported.
            // Since we don't have a bulk delete, we might need to iterate or add a specific endpoint.
            // For now, let's assuming we just want to remove the visual association.
            // Visual association comes from `allocations` or `assignments`. 
            // Since `isWbs` is false, it's only in `allocations`.
            // We need to find all allocations for this emp/project and delete them.

            // NOTE: Ideally we would have allocationsApi.deleteByProject(empId, projectId)
            // But we only have upsert/delete single id.
            // Let's assume for now we clear current visible months or just rely on backend to clean up?
            // "удалить можно только в том случае если в ВБС проекта нет задач на этого сотрудника" imply we just remove the entry.
            // If we assume `allocations` are the only thing keeping it there map-wise (aside from WBS), we need to wipe them.

            // Just for the current view's purpose, if we assume the user wants to remove the line.
            // We will fetch all allocations for this user/project and delete them.

            const emp = employees.find(e => e.id === empId);
            if (emp && emp.allocations) {
                const toDelete = emp.allocations.filter(a => a.projectId === projectId);
                await Promise.all(toDelete.map(a => allocationsApi.delete(a.id)));
                await loadEmployees();
            }

        } catch (err) {
            console.error(err);
            alert('Ошибка при удалении проекта');
        } finally {
            setIsUpdating(false);
        }
    };

    // Subcomponent for input to handle local state
    const HourInput = ({ initialValue, onSave, editable }) => {
        const [value, setValue] = useState(initialValue);

        useEffect(() => {
            setValue(initialValue);
        }, [initialValue]);

        const handleBlur = () => {
            if (value !== initialValue) {
                onSave(value);
            }
        };

        const handleKeyDown = (e) => {
            if (e.key === 'Enter') {
                e.currentTarget.blur();
            }
        };

        // Без прав на редактирование загрузки показываем значение как текст
        if (!editable) {
            return (
                <span
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        fontSize: '0.9rem',
                        fontWeight: 600,
                        color: value > 0 ? 'var(--text-primary)' : 'var(--text-secondary)',
                        display: 'inline-block',
                        minWidth: '48px',
                    }}
                    title="Редактирование загрузки доступно только РИП и администратору"
                >
                    {value} ч
                </span>
            );
        }

        return (
            <input
                type="number"
                min="0" max="300"
                className="input-subtle"
                style={{
                    width: '60px',
                    textAlign: 'center',
                    background: 'rgba(255,255,255,0.05)',
                    border: '1px solid transparent',
                    borderRadius: '4px',
                    color: value > 0 ? 'var(--text-primary)' : 'var(--text-secondary)'
                }}
                value={value}
                onFocus={(e) => e.target.style.borderColor = 'var(--accent-primary)'}
                onBlur={handleBlur}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => setValue(e.target.value)}
                onKeyDown={handleKeyDown}
            />
        );
    };

    // --- Render ---
    return (
        <div style={{ paddingBottom: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
                <div>
                    <h1>Планирование Ресурсов (Часы)</h1>
                    <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginTop: '1rem' }}>
                        <select
                            value={selectedDeptId || ''}
                            onChange={e => setSelectedDeptId(e.target.value)}
                            style={{ fontSize: '1.1rem', padding: '0.5rem 1rem' }}
                        >
                            {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                        </select>

                        {/* Planning Horizon Selector */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginLeft: '1rem', background: 'var(--bg-secondary)', padding: '0.25rem 0.5rem', borderRadius: '6px' }}>
                            <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Горизонт:</span>
                            <select
                                value={planningHorizon}
                                onChange={e => setPlanningHorizon(Number(e.target.value))}
                                style={{ background: 'transparent', border: 'none', fontWeight: 'bold', cursor: 'pointer' }}
                            >
                                <option value={3}>3 мес</option>
                                <option value={6}>6 мес</option>
                                <option value={12}>12 мес</option>
                                <option value={24}>24 мес</option>
                            </select>
                        </div>

                        {/* Период: ретроспектива/вперёд */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', background: 'var(--bg-secondary)', padding: '0.25rem 0.5rem', borderRadius: '6px' }}>
                            <button
                                onClick={() => setMonthOffset(o => o - 1)}
                                title="Отмотать на месяц назад"
                                style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: '2px', color: 'var(--text-primary)' }}
                            ><ChevronLeft size={16} /></button>
                            <span style={{ fontSize: '0.85rem', fontWeight: 'bold', minWidth: '130px', textAlign: 'center' }}>
                                {format(months[0], 'LLL yyyy', { locale: ru })} – {format(months[months.length - 1], 'LLL yyyy', { locale: ru })}
                            </span>
                            <button
                                onClick={() => setMonthOffset(o => Math.min(0, o + 1))}
                                disabled={monthOffset >= 0}
                                title="На месяц вперёд"
                                style={{ background: 'none', border: 'none', cursor: monthOffset >= 0 ? 'default' : 'pointer', display: 'flex', padding: '2px', color: 'var(--text-primary)', opacity: monthOffset >= 0 ? 0.3 : 1 }}
                            ><ChevronRight size={16} /></button>
                            {monthOffset !== 0 && (
                                <button
                                    onClick={() => setMonthOffset(0)}
                                    title="Вернуться к текущему месяцу"
                                    style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.75rem', color: 'var(--accent-primary)', whiteSpace: 'nowrap' }}
                                >сейчас</button>
                            )}
                        </div>

                        {/* Синхронизация с Kaiten */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', marginLeft: 'auto' }}>
                            <button
                                onClick={handleKaitenSync}
                                disabled={kaitenSyncing}
                                title={kaitenSettings.enabled ? 'Получить фактические часы из Kaiten (по связанным задачам, включая дочерние карточки)' : 'Kaiten не настроен на сервере'}
                                style={{
                                    display: 'flex', alignItems: 'center', gap: '0.4rem',
                                    padding: '0.35rem 0.75rem', borderRadius: '6px', cursor: kaitenSyncing ? 'wait' : 'pointer',
                                    background: 'var(--bg-tertiary)', border: `1px solid ${kaitenSettings.enabled ? FACT_COLOR : 'var(--border-color)'}`,
                                    color: 'var(--text-primary)', fontWeight: 600, fontSize: '0.85rem',
                                    opacity: kaitenSettings.enabled ? 1 : 0.5,
                                }}
                            >
                                <RefreshCw size={14} className={kaitenSyncing ? 'spin' : ''} />
                                Факт из Kaiten
                            </button>
                            {spentData.lastSyncedAt && (
                                <small style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>
                                    синк: {format(new Date(spentData.lastSyncedAt), 'dd.MM.yyyy HH:mm')}
                                </small>
                            )}
                        </div>

                        {isUpdating && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)' }}>
                                <Loader size={16} className="spin" />
                                Обновление...
                            </span>
                        )}
                    </div>
                </div>
            </div>

            <div className="card" style={{ overflowX: 'auto' }}>
                <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                    <thead>
                        <tr>
                            <th style={{ textAlign: 'left', padding: '1rem', minWidth: '250px', position: 'sticky', left: 0, background: 'var(--bg-secondary)', zIndex: 10 }}>Сотрудник</th>
                            {months.map(m => (
                                <th key={m.toString()} style={{ textAlign: 'center', minWidth: '100px', padding: '0.5rem' }}>
                                    {format(m, 'MMM yyyy', { locale: ru })}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {deptEmployees.map(emp => {
                            const isExpanded = expandedEmployees[emp.id];
                            // Calculate data for header row (Totals)
                            const monthTotals = months.map(m => {
                                const allocations = getAllocatedHours(emp, m);
                                const totalAllocated = Object.values(allocations).reduce((a, b) => a + b, 0);
                                const required = calculateRequiredHours(emp.id, m);
                                return { totalAllocated, required };
                            });

                            const empProjects = getEmployeeProjects(emp);

                            return (
                                <React.Fragment key={emp.id}>
                                    {/* Main Employee Row */}
                                    <tr
                                        onClick={() => toggleExpand(emp.id)}
                                        style={{ borderBottom: isExpanded ? 'none' : '1px solid var(--border-color)', cursor: 'pointer', background: isExpanded ? 'var(--bg-tertiary)' : 'transparent' }}
                                    >
                                        <td style={{ padding: '1rem', position: 'sticky', left: 0, background: isExpanded ? 'var(--bg-tertiary)' : 'var(--bg-primary)', zIndex: 5 }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                                                <div>
                                                    <div style={{ fontWeight: '600' }}>{emp.fullName || emp.name}</div>
                                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{emp.grade?.name || 'No Grade'}</div>
                                                </div>
                                            </div>
                                        </td>
                                        {monthTotals.map((data, idx) => {
                                            const spent = getSpentTotal(emp.id, months[idx]);
                                            return (
                                                <td key={idx} style={{ textAlign: 'center', padding: '0.5rem' }}>
                                                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                                        <span style={{
                                                            fontWeight: 'bold',
                                                            color: data.totalAllocated > 168 ? 'var(--accent-danger)' : (data.totalAllocated < 100 ? 'var(--text-secondary)' : 'var(--accent-success)')
                                                        }}>
                                                            {data.totalAllocated} ч
                                                        </span>
                                                        {data.required > 0 && (
                                                            <span style={{ fontSize: '0.75rem', color: 'var(--accent-primary)' }}>
                                                                WBS: {data.required}
                                                            </span>
                                                        )}
                                                        {spent > 0 && (
                                                            <span style={{ fontSize: '0.75rem', color: FACT_COLOR }} title="Фактические часы из Kaiten">
                                                                Факт: {spent}
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                            );
                                        })}
                                    </tr>

                                    {/* Expanded Details */}
                                    {isExpanded && (
                                        <>
                                            {/* Sub-row: WBS Required */}
                                            <tr style={{ background: 'var(--bg-secondary)' }}>
                                                <td style={{ padding: '0.5rem 1rem 0.5rem 2rem', fontSize: '0.9rem', color: 'var(--text-secondary)', position: 'sticky', left: 0, background: 'var(--bg-secondary)', zIndex: 5 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                        <Link2 size={14} />
                                                        Потребность (WBS)
                                                    </div>
                                                </td>
                                                {months.map((m, idx) => (
                                                    <td key={idx} style={{ textAlign: 'center', padding: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                                                        {calculateRequiredHours(emp.id, m) || '-'}
                                                    </td>
                                                ))}
                                            </tr>

                                            {/* Sub-row: Fact from Kaiten */}
                                            <tr style={{ background: 'var(--bg-secondary)' }}>
                                                <td style={{ padding: '0.5rem 1rem 0.5rem 2rem', fontSize: '0.9rem', color: FACT_COLOR, position: 'sticky', left: 0, background: 'var(--bg-secondary)', zIndex: 5 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                                                        <Clock size={14} />
                                                        Факт (Kaiten)
                                                    </div>
                                                </td>
                                                {months.map((m, idx) => (
                                                    <td key={idx} style={{ textAlign: 'center', padding: '0.5rem', color: FACT_COLOR, fontSize: '0.9rem' }}>
                                                        {getSpentTotal(emp.id, m) || '-'}
                                                    </td>
                                                ))}
                                            </tr>

                                            {/* Sub-rows: Projects */}
                                            {empProjects.map(proj => (
                                                <tr key={proj.id} style={{ background: 'var(--bg-secondary)' }}>
                                                    <td style={{ padding: '0.5rem 1rem 0.5rem 2rem', fontSize: '0.9rem', position: 'sticky', left: 0, background: 'var(--bg-secondary)', zIndex: 5 }}>
                                                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                                                            <span>{proj.name}</span>
                                                            {canEditLoadHere && (
                                                                <button
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleDeleteProject(emp.id, proj.id, proj.isWbs);
                                                                    }}
                                                                    title={proj.isWbs ? "Нельзя удалить проект с активными задачами" : "Удалить проект у сотрудника"}
                                                                    style={{
                                                                        background: 'none',
                                                                        border: 'none',
                                                                        cursor: 'pointer',
                                                                        opacity: 0.5,
                                                                        display: 'flex',
                                                                        color: proj.isWbs ? 'var(--text-disabled)' : 'var(--danger)'
                                                                    }}
                                                                >
                                                                    <Trash2 size={14} />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </td>
                                                    {months.map((m, idx) => {
                                                        const allocs = getAllocatedHours(emp, m);
                                                        const val = allocs[proj.id] || 0;
                                                        const reqByProject = calculateRequiredHoursByProject(emp.id, m);
                                                        const reqVal = reqByProject[proj.id] || 0;
                                                        const spentVal = getSpentByProject(emp.id, proj.id, m);
                                                        const spentTooltip = getSpentTasksTooltip(emp.id, proj.id, m);
                                                        return (
                                                            <td key={idx} style={{ textAlign: 'center', padding: '0.25rem' }}>
                                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                                                                    {/* WBS requirement for this project */}
                                                                    {reqVal > 0 && (
                                                                        <span style={{ fontSize: '0.7rem', color: 'var(--accent-primary)' }}>
                                                                            WBS: {reqVal}
                                                                        </span>
                                                                    )}
                                                                    {/* Fact hours from Kaiten (tasks incl. child cards) */}
                                                                    {spentVal > 0 && (
                                                                        <span
                                                                            style={{ fontSize: '0.7rem', color: FACT_COLOR, cursor: spentTooltip ? 'help' : 'default' }}
                                                                            title={spentTooltip ? `Задачи (вкл. дочерние карты Kaiten):\n${spentTooltip}` : 'Фактические часы из Kaiten'}
                                                                        >
                                                                            Факт: {spentVal}
                                                                        </span>
                                                                    )}
                                                                    {/* Allocated hours input */}
                                                                    <HourInput
                                                                        initialValue={val}
                                                                        onSave={(newValue) => handleHourChange(emp.id, proj.id, m, newValue)}
                                                                        editable={canEditLoadHere}
                                                                    />
                                                                </div>
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}

                                            {/* Add Project Actions */}
                                            {canEditLoadHere && (
                                                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
                                                    <td colSpan={months.length + 1} style={{ padding: '0.5rem 1rem 1rem 2rem' }}>
                                                        <select
                                                            style={{ fontSize: '0.9rem', padding: '0.25rem' }}
                                                            onChange={(e) => {
                                                                if (e.target.value) {
                                                                    addProjectToEmp(emp.id, e.target.value);
                                                                    e.target.value = '';
                                                                }
                                                            }}
                                                        >
                                                            <option value="">+ Добавить проект</option>
                                                            {projects
                                                                .filter(p => !empProjects.find(ep => ep.id === p.id))
                                                                .map(p => (
                                                                    <option key={p.id} value={p.id}>{p.name}</option>
                                                                ))}
                                                        </select>
                                                    </td>
                                                </tr>
                                            )}
                                        </>
                                    )}
                                </React.Fragment>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default Departments;
