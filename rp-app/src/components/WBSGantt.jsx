import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Gantt, ViewMode } from 'gantt-task-react';
import "gantt-task-react/dist/index.css";
import { format, addDays } from 'date-fns';

// --- Components ---

const LIST_COLUMN_WIDTH = '300px';

// Tiny floating tooltip for dates during interaction
const MinimalTooltip = ({ task }) => {
    return (
        <div style={{
            padding: '4px 8px',
            background: 'var(--bg-tertiary)',
            color: 'var(--text-primary)',
            fontSize: '11px',
            borderRadius: '4px',
            border: '1px solid var(--border-color)',
            boxShadow: '0 2px 5px rgba(0,0,0,0.2)',
            whiteSpace: 'nowrap'
        }}>
            {format(task.start, 'dd.MM')} - {format(task.end, 'dd.MM')}
        </div>
    );
};

// Task List Header
const TaskListHeader = ({ headerHeight }) => {
    return (
        <div
            style={{
                height: headerHeight,
                width: LIST_COLUMN_WIDTH,
                minWidth: LIST_COLUMN_WIDTH,
                maxWidth: LIST_COLUMN_WIDTH,
                display: 'flex',
                alignItems: 'center',
                paddingLeft: '1rem',
                borderBottom: '1px solid var(--border-color)',
                borderRight: '1px solid var(--border-color)',
                fontWeight: '600',
                color: 'var(--text-secondary)',
                boxSizing: 'border-box',
                background: 'var(--bg-secondary)',
            }}
        >
            Результат (Задача)
        </div>
    );
};

// Task List Rows
const TaskListTable = ({ rowHeight, tasks: displayTasks, onExpanderClick }) => {
    return (
        <div style={{ background: 'var(--bg-primary)', width: LIST_COLUMN_WIDTH }}>
            {displayTasks.map((t, i) => (
                <div
                    key={t.id}
                    title={t.name}
                    onClick={() => onExpanderClick(t)}
                    style={{
                        height: rowHeight,
                        width: LIST_COLUMN_WIDTH,
                        minWidth: LIST_COLUMN_WIDTH,
                        maxWidth: LIST_COLUMN_WIDTH,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'flex-start',
                        padding: '0 1rem',
                        borderBottom: '1px solid var(--border-color)',
                        borderRight: '1px solid var(--border-color)',
                        cursor: 'pointer',
                        boxSizing: 'border-box',
                        background: i % 2 === 0 ? 'rgba(255,255,255,0.01)' : 'rgba(255,255,255,0.03)',
                        overflow: 'hidden'
                    }}
                >
                    <div style={{
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        width: '100%',
                        color: 'var(--text-primary)'
                    }}>
                        {t.name}
                    </div>
                </div>
            ))}
        </div>
    );
};

// --- Helper: Transform WBS tasks to Gantt format ---
const transformToGanttTasks = (tasks, readOnly = false) => {
    return tasks
        .filter(t => t.startDate && t.releaseDate)
        .map(t => {
            const start = new Date(t.startDate);
            const end = new Date(t.releaseDate);

            if (isNaN(start.getTime()) || isNaN(end.getTime())) return null;

            // gantt-task-react draws broken bars when end <= start
            let safeEnd = end;
            if (safeEnd.getTime() <= start.getTime()) {
                safeEnd = addDays(start, 1);
            }

            let baseColor = 'var(--accent-primary)';
            if (t.statusPercent === 100) baseColor = 'var(--accent-success)';
            else if (t.statusPercent > 50) baseColor = 'var(--accent-warning)';

            return {
                start,
                end: safeEnd,
                name: t.result || 'Unnamed Task',
                id: t.id,
                type: 'task',
                progress: t.statusPercent || 0,
                isDisabled: readOnly,
                styles: {
                    progressColor: baseColor,
                    progressSelectedColor: baseColor,
                    backgroundColor: 'var(--bg-tertiary)',
                    backgroundSelectedColor: 'var(--text-secondary)',
                    barCornerRadius: 4,
                    barFill: 60
                },
                originalTask: t
            };
        })
        .filter(Boolean);
};

// --- Inner Gantt Wrapper that won't re-render during drag ---
const GanttWrapper = React.memo(({
    initialTasks,
    viewMode,
    onDateChange,
    onProgressChange,
    onExpanderClick
}) => {
    const [tasks, setTasks] = useState(initialTasks);

    useEffect(() => {
        const currentIds = tasks.map(t => t.id).join(',');
        const nextIds = initialTasks.map(t => t.id).join(',');

        if (currentIds !== nextIds) {
            setTasks(initialTasks);
        }
    }, [initialTasks, tasks]);

    const handleDateChangeInternal = useCallback((task) => {
        setTasks(prev => prev.map(t => t.id === task.id ? task : t));
        onDateChange(task);
    }, [onDateChange]);

    const handleProgressChangeInternal = useCallback((task) => {
        setTasks(prev => prev.map(t => t.id === task.id ? task : t));
        onProgressChange(task);
    }, [onProgressChange]);

    if (tasks.length === 0) {
        return (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-disabled)', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
                Нет задач с установленными датами для отображения на графике
            </div>
        );
    }

    return (
        <div className={`gantt-wrapper-view-${viewMode}`} style={{ height: '100%' }}>
            <Gantt
                tasks={tasks}
                viewMode={viewMode}
                locale="ru"
                listCellWidth={LIST_COLUMN_WIDTH}
                columnWidth={viewMode === ViewMode.Month ? 120 : viewMode === ViewMode.Week ? 80 : 30}
                barFill={60}
                barCornerRadius={4}
                barProgressColor="var(--accent-primary)"
                barProgressSelectedColor="var(--accent-primary)"
                barBackgroundColor="var(--bg-tertiary)"
                barBackgroundSelectedColor="var(--text-secondary)"
                projectBackgroundColor="var(--bg-tertiary)"
                projectBackgroundSelectedColor="var(--bg-secondary)"
                milestoneBackgroundColor="var(--accent-warning)"
                milestoneBackgroundSelectedColor="var(--accent-warning)"
                arrowColor="var(--text-secondary)"
                fontFamily="Inter, system-ui, sans-serif"
                fontSize="12px"
                rowHeight={45}
                headerHeight={80}
                onDateChange={handleDateChangeInternal}
                onProgressChange={handleProgressChangeInternal}
                onExpanderClick={onExpanderClick}
                TooltipContent={MinimalTooltip}
                TaskListHeader={TaskListHeader}
                TaskListTable={TaskListTable}
            />
        </div>
    );
});

// --- Main Component ---
const WBSGantt = ({ tasks, onUpdateTask, onEditTask, readOnly = false }) => {
    const [viewMode, setViewMode] = useState(ViewMode.Month);
    const tasksRef = useRef(tasks);
    useEffect(() => {
        tasksRef.current = tasks;
    }, [tasks]);

    const ganttTasks = useMemo(() => transformToGanttTasks(tasks, readOnly), [tasks, readOnly]);

    const handleDateChange = useCallback((task) => {
        if (readOnly) return;
        const original = tasksRef.current.find(t => t.id === task.id);
        if (!original) return;

        const updatedTask = {
            ...original,
            startDate: format(task.start, 'yyyy-MM-dd'),
            releaseDate: format(task.end, 'yyyy-MM-dd'),
        };

        onUpdateTask(updatedTask);
    }, [onUpdateTask, readOnly]);

    const handleProgressChange = useCallback((task) => {
        if (readOnly) return;
        const original = tasksRef.current.find(t => t.id === task.id);
        if (!original) return;

        const updatedTask = {
            ...original,
            statusPercent: task.progress
        };

        onUpdateTask(updatedTask);
    }, [onUpdateTask, readOnly]);

    const handleExpanderClick = useCallback((task) => {
        if (onEditTask && task.originalTask) {
            onEditTask(task.originalTask);
        }
    }, [onEditTask]);

    if (ganttTasks.length === 0) {
        return (
            <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-disabled)', background: 'var(--bg-secondary)', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
                Нет задач с установленными датами для отображения на графике
            </div>
        );
    }

    return (
        <div className="gantt-container" style={{
            background: 'var(--bg-primary)',
            borderRadius: '12px',
            padding: '0 1rem 0.5rem 1rem',
            height: '80vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 4px 20px rgba(0,0,0,0.2)'
        }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', marginBottom: '4px', height: '40px' }}>
                <div style={{ display: 'flex', background: 'var(--bg-tertiary)', borderRadius: '8px', padding: '4px' }}>
                    {[
                        { mode: ViewMode.Day, label: 'День' },
                        { mode: ViewMode.Week, label: 'Неделя' },
                        { mode: ViewMode.Month, label: 'Месяц' }
                    ].map(m => (
                        <button
                            key={m.label}
                            onClick={() => setViewMode(m.mode)}
                            style={{
                                padding: '6px 14px',
                                border: 'none',
                                background: viewMode === m.mode ? 'var(--bg-secondary)' : 'transparent',
                                borderRadius: '6px',
                                boxShadow: viewMode === m.mode ? '0 2px 4px rgba(0,0,0,0.1)' : 'none',
                                cursor: 'pointer',
                                color: viewMode === m.mode ? 'var(--text-primary)' : 'var(--text-secondary)',
                                fontWeight: 500,
                                fontSize: '0.9rem',
                                transition: 'all 0.2s',
                            }}
                        >
                            {m.label}
                        </button>
                    ))}
                </div>
            </div>

            <div style={{
                flex: 1,
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                background: 'var(--bg-primary)',
                position: 'relative',
                minHeight: '400px',
                overflowY: 'auto',
                overflowX: 'hidden'
            }}>
                <GanttWrapper
                    initialTasks={ganttTasks}
                    viewMode={viewMode}
                    onDateChange={handleDateChange}
                    onProgressChange={handleProgressChange}
                    onExpanderClick={handleExpanderClick}
                />
            </div>
            <style>{`
                .gantt-tooltip {
                   padding: 0 !important;
                   background: transparent !important;
                   box-shadow: none !important;
                }
                
                .gantt-container svg {
                    background-color: var(--bg-primary) !important;
                }
                
                .gantt-container line[stroke="#ebebeb"], 
                .gantt-container line[stroke="#e0e0e0"] {
                    stroke: var(--border-color) !important;
                    stroke-opacity: 0.4;
                }
                
                .gantt-container rect[fill="#ffffff"] {
                    fill: var(--bg-secondary) !important;
                }
                
                .gantt-container rect[fill="#f5f5f5"] {
                    fill: rgba(255, 255, 255, 0.02) !important;
                }
                
                .gantt-container text {
                    fill: var(--text-secondary) !important;
                }
                
                /* Day View Header Stacking Logic */
                .gantt-wrapper-view-Day g[data-testid="grid-column-header"] text {
                   writing-mode: vertical-rl;
                   text-orientation: upright;
                   transform: translateY(-5px);
                   letter-spacing: -2px;
                   font-size: 9px !important;
                }

                .gantt-container line[stroke="tomato"] {
                    stroke: var(--accent-primary) !important;
                    stroke-width: 2;
                }

                .gantt-container ::-webkit-scrollbar {
                    width: 12px;
                    height: 12px;
                }
                .gantt-container ::-webkit-scrollbar-track {
                    background: var(--bg-primary);
                    border-radius: 6px;
                }
                .gantt-container ::-webkit-scrollbar-thumb {
                    background: var(--bg-tertiary);
                    border: 3px solid var(--bg-primary);
                    border-radius: 6px;
                }
                .gantt-container ::-webkit-scrollbar-thumb:hover {
                    background: var(--text-disabled);
                }
                
                .gantt-container > div {
                    height: 100%;
                }

                /* Sticky horizontal scrollbar for gantt-task-react */
                .gantt-container div[class*="_2k9Ys"] {
                    position: sticky !important;
                    bottom: 0;
                    z-index: 100;
                    background: var(--bg-primary);
                    border-top: 1px solid var(--border-color);
                    box-shadow: 0 -2px 10px rgba(0,0,0,0.1);
                }
            `}</style>
        </div>
    );
};

export default WBSGantt;
