import React, { createContext, useState, useContext, useEffect } from 'react';
import { PROJECTS, EMPLOYEES, DEPARTMENTS, TASKS, ROLES, GRADES } from '../mockData';
import { projectsApi, employeesApi, departmentsApi, tasksApi, analyticsApi, rolesApi, erpRolesApi, stagesApi } from '../api/client';

const DataContext = createContext();
const USE_API = import.meta.env.VITE_USE_API === 'true';
console.log('DataContext: Mode =', USE_API ? 'API (Production)' : 'MOCK (Development)');
console.log('DataContext: API_URL =', import.meta.env.VITE_API_URL || 'http://localhost:3001/api');

export const useData = () => useContext(DataContext);

export const DataProvider = ({ children }) => {
    const [projects, setProjects] = useState(PROJECTS);
    const [employees, setEmployees] = useState(EMPLOYEES);
    const [departments, setDepartments] = useState(DEPARTMENTS);
    const [tasks, setTasks] = useState(TASKS);
    const [roles, setRoles] = useState([]);           // Технологические роли из БД
    const [erpRoles, setErpRoles] = useState([]);     // ERP роли из БД
    const [grades, setGrades] = useState([]);
    const [isLoading, setIsLoading] = useState(USE_API);
    const [error, setError] = useState(null);

    // Load data from API on mount
    useEffect(() => {
        if (!USE_API) return;

        const loadData = async () => {
            try {
                setIsLoading(true);
                const [projectsData, employeesData, departmentsData, dictionaries, rolesData, erpRolesData, allTasks] = await Promise.all([
                    projectsApi.getAll(),
                    employeesApi.getAll(),
                    departmentsApi.getAll(),
                    analyticsApi.getDictionaries(),
                    rolesApi.getAll(),
                    erpRolesApi.getAll(),
                    tasksApi.getAll(),
                ]);

                setProjects(projectsData);
                setEmployees(employeesData);
                setDepartments(departmentsData);
                setRoles(rolesData || []);
                setErpRoles(erpRolesData || []);
                setGrades(dictionaries.grades || []);
                setTasks(allTasks || []);
                setError(null);
            } catch (err) {
                console.error('Failed to load data from API:', err);
                setError('Ошибка загрузки данных. Используются моковые данные.');
                // Keep mock data as fallback
            } finally {
                setIsLoading(false);
            }
        };

        loadData();
    }, []);

    // Load employees data (for refresh after allocations change)
    const loadEmployees = async () => {
        if (!USE_API) return;
        try {
            const employeesData = await employeesApi.getAll();
            setEmployees(employeesData);
        } catch (err) {
            console.error('Failed to reload employees:', err);
        }
    };

    // Load tasks for a specific project
    const loadProjectTasks = async (projectId) => {
        if (!USE_API) return;
        try {
            const wbs = await projectsApi.getWBS(projectId);
            // Merge with existing tasks
            setTasks(prev => {
                const otherTasks = prev.filter(t => t.projectId !== projectId);
                return [...otherTasks, ...wbs];
            });
        } catch (err) {
            console.error('Failed to load WBS:', err);
        }
    };

    // === PROJECTS ===
    const addProject = async (project) => {
        if (USE_API) {
            try {
                const newProject = await projectsApi.create(project);
                setProjects([...projects, newProject]);
                return newProject;
            } catch (err) {
                console.error('Failed to create project:', err);
                throw err;
            }
        } else {
            const newProject = { ...project, id: `p${Date.now()}` };
            setProjects([...projects, newProject]);
            return newProject;
        }
    };

    const updateProject = async (updatedProject) => {
        if (USE_API) {
            try {
                const result = await projectsApi.update(updatedProject.id, updatedProject);
                setProjects(projects.map(p => p.id === result.id ? result : p));
                return result;
            } catch (err) {
                console.error('Failed to update project:', err);
                throw err;
            }
        } else {
            setProjects(projects.map(p => p.id === updatedProject.id ? updatedProject : p));
        }
    };

    const deleteProject = async (projectId) => {
        if (USE_API) {
            try {
                await projectsApi.delete(projectId);
                // Remove project from state
                setProjects(projects.filter(p => p.id !== projectId));
                // Remove tasks associated with the deleted project
                setTasks(tasks.filter(t => t.projectId !== projectId));
                // Reload employees to update allocations (they are cascade-deleted in DB)
                await loadEmployees();
            } catch (err) {
                console.error('Failed to delete project:', err);
                throw err;
            }
        } else {
            setProjects(projects.filter(p => p.id !== projectId));
            setTasks(tasks.filter(t => t.projectId !== projectId));
        }
    };

    // === EMPLOYEES ===
    const addEmployee = async (employee) => {
        if (USE_API) {
            try {
                const newEmployee = await employeesApi.create(employee);
                setEmployees([...employees, newEmployee]);
                return newEmployee;
            } catch (err) {
                console.error('Failed to create employee:', err);
                throw err;
            }
        } else {
            const newEmployee = { ...employee, id: `e${Date.now()}` };
            setEmployees([...employees, newEmployee]);
            return newEmployee;
        }
    };

    const updateEmployee = async (updatedEmployee) => {
        if (USE_API) {
            try {
                const result = await employeesApi.update(updatedEmployee.id, updatedEmployee);
                setEmployees(employees.map(e => e.id === result.id ? result : e));
                return result;
            } catch (err) {
                console.error('Failed to update employee:', err);
                throw err;
            }
        } else {
            setEmployees(employees.map(e => e.id === updatedEmployee.id ? updatedEmployee : e));
        }
    };

    const deleteEmployee = async (employeeId) => {
        if (USE_API) {
            try {
                await employeesApi.delete(employeeId);
                setEmployees(employees.filter(e => e.id !== employeeId));
            } catch (err) {
                console.error('Failed to delete employee:', err);
                throw err;
            }
        } else {
            setEmployees(employees.filter(e => e.id !== employeeId));
        }
    };

    // === TASKS ===
    const addTask = async (task) => {
        // Optimistic update (with temporary ID)
        const tempId = `temp-${Date.now()}`;
        const tempTask = { ...task, id: tempId, isOptimistic: true };
        setTasks(prev => [...prev, tempTask]);

        if (USE_API) {
            try {
                const newTask = await tasksApi.create(task);
                // Replace temp task with real one
                setTasks(prev => prev.map(t => t.id === tempId ? newTask : t));
                // Reload tasks for this project to get fresh data from server (associations etc)
                await loadProjectTasks(task.projectId);
                return newTask;
            } catch (err) {
                // Rollback on error
                setTasks(prev => prev.filter(t => t.id !== tempId));
                console.error('Failed to create task:', err);
                throw err;
            }
        } else {
            const newTask = { ...task, id: `t${Date.now()}` };
            setTasks(prev => prev.map(t => t.id === tempId ? newTask : t));
            return newTask;
        }
    };

    const updateTask = async (updatedTask) => {
        console.log('DataContext updateTask - Sending to API:', updatedTask);
        console.log('DataContext updateTask - stageId:', updatedTask.stageId);
        console.log('DataContext updateTask - epicId:', updatedTask.epicId);

        // Optimistic update
        const previousTasks = [...tasks];
        setTasks(prev => prev.map(t => t.id === updatedTask.id ? { ...t, ...updatedTask } : t));

        if (USE_API) {
            try {
                const result = await tasksApi.update(updatedTask.id, updatedTask);
                console.log('DataContext updateTask - Received from API:', result);
                console.log('DataContext updateTask - Received stageId:', result.stageId);
                // Surgically update the single task with server-side data (like estimatedCost)
                // instead of reloading everything, which causes jumps.
                setTasks(prev => prev.map(t => t.id === result.id ? result : t));
                return result;
            } catch (err) {
                // Rollback on error
                setTasks(previousTasks);
                console.error('Failed to update task:', err);
                throw err;
            }
        }
    };

    const deleteTask = async (taskId, projectId) => {
        if (USE_API) {
            try {
                await tasksApi.delete(taskId);
                setTasks(tasks.filter(t => t.id !== taskId));
            } catch (err) {
                console.error('Failed to delete task:', err);
                throw err;
            }
        } else {
            setTasks(tasks.filter(t => t.id !== taskId));
        }
    };

    // === DEPARTMENTS ===
    const addDepartment = async (dept) => {
        if (USE_API) {
            try {
                const newDept = await departmentsApi.create(dept);
                setDepartments([...departments, newDept]);
                return newDept;
            } catch (err) {
                console.error('Failed to create department:', err);
                throw err;
            }
        } else {
            const newDept = { ...dept, id: `d${Date.now()}` };
            setDepartments([...departments, newDept]);
            return newDept;
        }
    };

    const updateDepartment = async (updatedDept) => {
        if (USE_API) {
            try {
                const result = await departmentsApi.update(updatedDept.id, updatedDept);
                setDepartments(departments.map(d => d.id === result.id ? result : d));
                return result;
            } catch (err) {
                console.error('Failed to update department:', err);
                throw err;
            }
        } else {
            setDepartments(departments.map(d => d.id === updatedDept.id ? updatedDept : d));
        }
    };

    const deleteDepartment = async (deptId) => {
        if (USE_API) {
            try {
                await departmentsApi.delete(deptId);
                setDepartments(departments.filter(d => d.id !== deptId));
            } catch (err) {
                console.error('Failed to delete department:', err);
                throw err;
            }
        } else {
            setDepartments(departments.filter(d => d.id !== deptId));
        }
    };

    // === STAGES ===
    const addStage = async (stage) => {
        if (USE_API) {
            try {
                return await stagesApi.create(stage);
            } catch (err) {
                console.error('Failed to create stage:', err);
                throw err;
            }
        }
    };

    const updateStage = async (stageId, data) => {
        if (USE_API) {
            try {
                return await stagesApi.update(stageId, data);
            } catch (err) {
                console.error('Failed to update stage:', err);
                throw err;
            }
        }
    };

    const deleteStage = async (stageId) => {
        if (USE_API) {
            try {
                await stagesApi.delete(stageId);
            } catch (err) {
                console.error('Failed to delete stage:', err);
                throw err;
            }
        }
    };

    // Refresh data from API
    const refreshData = async () => {
        if (!USE_API) return;

        try {
            const [projectsData, employeesData, departmentsData, rolesData, erpRolesData] = await Promise.all([
                projectsApi.getAll(),
                employeesApi.getAll(),
                departmentsApi.getAll(),
                rolesApi.getAll(),
                erpRolesApi.getAll(),
            ]);
            setProjects(projectsData);
            setEmployees(employeesData);
            setDepartments(departmentsData);
            setRoles(rolesData);
            setErpRoles(erpRolesData);
        } catch (err) {
            console.error('Refresh failed:', err);
        }
    };

    // Reload a single project (useful after WBS import)
    const reloadProject = async (projectId) => {
        if (!USE_API) return;
        try {
            const updatedProject = await projectsApi.getById(projectId);
            setProjects(prev => prev.map(p => p.id === projectId ? updatedProject : p));
            // Also reload tasks for this project
            await loadProjectTasks(projectId);
            return updatedProject;
        } catch (err) {
            console.error('Failed to reload project:', err);
            throw err;
        }
    };

    return (
        <DataContext.Provider value={{
            projects, addProject, updateProject, deleteProject,
            employees, addEmployee, updateEmployee, deleteEmployee, loadEmployees,
            departments, addDepartment, updateDepartment, deleteDepartment,
            tasks, addTask, updateTask, deleteTask, loadProjectTasks,
            roles, erpRoles, grades, ROLES, GRADES,
            addStage, updateStage, deleteStage,
            isLoading, error, refreshData, reloadProject,
            useApi: USE_API
        }}>
            {children}
        </DataContext.Provider>
    );
};
