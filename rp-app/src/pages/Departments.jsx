
import React, { useState, useMemo } from 'react';
import { useData } from '../context/DataContext';
import { startOfMonth, endOfMonth, eachMonthOfInterval, addMonths, format, differenceInCalendarDays, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { Plus, ChevronDown, ChevronRight, Loader, Info, Link2, AlertTriangle } from 'lucide-react';
import { allocationsApi } from '../api/client';

const Departments = () => {
    const { departments, employees, projects, tasks, updateEmployee, isLoading, useApi, loadEmployees } = useData();
    const [selectedDeptId, setSelectedDeptId] = useState(departments[0]?.id);
    const [expandedEmployees, setExpandedEmployees] = useState({});
    const [isUpdating, setIsUpdating] = useState(false);

    // Date Range (Current Month + 5 Future Months)
    const months = useMemo(() => eachMonthOfInterval({
        start: startOfMonth(new Date()),
        end: endOfMonth(addMonths(new Date(), 5))
    }), []);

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

    // Utility to get unique projects for employee:
    // 1. From task assignments (auto-appear)
    // 2. From existing allocations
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
            return { id: pid, name: proj?.name || 'Unknown Project' };
        });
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
                                        {monthTotals.map((data, idx) => (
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
                                                </div>
                                            </td>
                                        ))}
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

                                            {/* Sub-rows: Projects */}
                                            {empProjects.map(proj => (
                                                <tr key={proj.id} style={{ background: 'var(--bg-secondary)' }}>
                                                    <td style={{ padding: '0.5rem 1rem 0.5rem 2rem', fontSize: '0.9rem', position: 'sticky', left: 0, background: 'var(--bg-secondary)', zIndex: 5 }}>
                                                        {proj.name}
                                                    </td>
                                                    {months.map((m, idx) => {
                                                        const allocs = getAllocatedHours(emp, m);
                                                        const val = allocs[proj.id] || 0;
                                                        const reqByProject = calculateRequiredHoursByProject(emp.id, m);
                                                        const reqVal = reqByProject[proj.id] || 0;
                                                        return (
                                                            <td key={idx} style={{ textAlign: 'center', padding: '0.25rem' }}>
                                                                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                                                                    {/* WBS requirement for this project */}
                                                                    {reqVal > 0 && (
                                                                        <span style={{ fontSize: '0.7rem', color: 'var(--accent-primary)' }}>
                                                                            WBS: {reqVal}
                                                                        </span>
                                                                    )}
                                                                    {/* Allocated hours input */}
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
                                                                            color: val > 0 ? 'var(--text-primary)' : 'var(--text-secondary)'
                                                                        }}
                                                                        value={val}
                                                                        onFocus={(e) => e.target.style.borderColor = 'var(--accent-primary)'}
                                                                        onBlur={(e) => {
                                                                            e.target.style.borderColor = 'transparent';
                                                                            handleHourChange(emp.id, proj.id, m, e.target.value);
                                                                        }}
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        onChange={() => { }}
                                                                        onKeyDown={(e) => {
                                                                            if (e.key === 'Enter') {
                                                                                e.currentTarget.blur();
                                                                            }
                                                                        }}
                                                                    />
                                                                </div>
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            ))}

                                            {/* Add Project Actions */}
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
