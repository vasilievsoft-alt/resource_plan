
import React from 'react';
import { useData } from '../context/DataContext';

const Dashboard = () => {
    const { projects, employees, tasks } = useData();

    const StatCard = ({ title, value, color }) => (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <h3 style={{ fontSize: '1rem', color: 'var(--text-secondary)', fontWeight: '500' }}>{title}</h3>
            <div style={{ fontSize: '2.5rem', fontWeight: 'bold', color: color }}>{value}</div>
        </div>
    );

    return (
        <div>
            <h1 style={{ marginBottom: '2rem' }}>Панель управления</h1>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.5rem', marginBottom: '3rem' }}>
                <StatCard title="Активные проекты" value={projects.length} color="#60a5fa" />
                <StatCard title="Сотрудники" value={employees.length} color="#34d399" />
                <StatCard title="Задачи в работе" value={tasks.filter(t => t.status < 100).length} color="#fbbf24" />
                <StatCard title="Завершено задач" value={tasks.filter(t => t.status === 100).length} color="#a78bfa" />
            </div>

            <div className="card">
                <h2 style={{ marginBottom: '1.5rem' }}>Быстрый старт</h2>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                    Добро пожаловать в Систему Ресурсного Планирования. Выберите раздел в меню слева для начала работы.
                </p>
                <div style={{ display: 'flex', gap: '1rem' }}>
                    <a href="/projects" className="btn btn-primary">Перейти к Проектам</a>
                    <a href="/wbs" className="btn btn-secondary">Управление WBS</a>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
