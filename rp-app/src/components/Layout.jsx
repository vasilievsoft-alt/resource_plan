
import React from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, Users, Briefcase, GitPullRequest, Layers, LogOut, User, Shield } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Layout = () => {
    const { user, logout } = useAuth();

    const navItems = [
        { to: '/', icon: <LayoutDashboard size={20} />, label: 'Главная' },
        { to: '/projects', icon: <Briefcase size={20} />, label: 'Проекты' },
        { to: '/employees', icon: <Users size={20} />, label: 'Сотрудники' },
        { to: '/departments', icon: <Layers size={20} />, label: 'Отделы' },
        { to: '/wbs', icon: <GitPullRequest size={20} />, label: 'WBS & Задачи' },
    ];

    if (user?.isSuperadmin) {
        navItems.push({ to: '/admin', icon: <Shield size={20} />, label: 'Администрирование' });
    }

    return (
        <div style={{ display: 'flex', minHeight: '100vh' }}>
            <aside style={{
                width: '260px',
                backgroundColor: 'var(--bg-secondary)',
                borderRight: '1px solid var(--border-color)',
                padding: '1.5rem',
                position: 'fixed',
                height: '100vh',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column'
            }}>
                <div style={{ marginBottom: '2rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div style={{ width: '32px', height: '32px', background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', borderRadius: '8px' }}></div>
                    <h2 style={{ fontSize: '1.25rem', fontWeight: '700' }}>ResourcePlan</h2>
                </div>

                <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: 1 }}>
                    {navItems.map((item) => (
                        <NavLink
                            key={item.to}
                            to={item.to}
                            end={item.to === '/'}
                            style={({ isActive }) => ({
                                display: 'flex',
                                alignItems: 'center',
                                gap: '0.75rem',
                                padding: '0.75rem 1rem',
                                borderRadius: '8px',
                                color: isActive ? 'white' : 'var(--text-secondary)',
                                backgroundColor: isActive ? 'var(--accent-primary)' : 'transparent',
                                fontWeight: isActive ? 600 : 500,
                                textDecoration: 'none',
                                transition: 'all 0.2s',
                            })}
                        >
                            {item.icon}
                            {item.label}
                        </NavLink>
                    ))}
                </nav>

                {/* User Info & Logout */}
                <div style={{
                    borderTop: '1px solid var(--border-color)',
                    paddingTop: '1rem',
                    marginTop: '1rem'
                }}>
                    <div style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.75rem',
                        padding: '0.75rem',
                        background: 'var(--bg-tertiary)',
                        borderRadius: '8px',
                        marginBottom: '0.75rem'
                    }}>
                        <div style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '50%',
                            background: 'var(--accent-primary)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center'
                        }}>
                            <User size={18} color="white" />
                        </div>
                        <div>
                            <div style={{ fontWeight: '600', fontSize: '0.9rem' }}>{user?.login || 'User'}</div>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                {user?.isSuperadmin ? 'Администратор' : 'Пользователь'}
                            </div>
                        </div>
                    </div>

                    <button
                        onClick={logout}
                        style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.5rem',
                            padding: '0.75rem',
                            background: 'transparent',
                            border: '1px solid var(--border-color)',
                            borderRadius: '8px',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                        }}
                        onMouseOver={(e) => e.currentTarget.style.borderColor = 'var(--accent-danger)'}
                        onMouseOut={(e) => e.currentTarget.style.borderColor = 'var(--border-color)'}
                    >
                        <LogOut size={18} />
                        Выйти
                    </button>
                </div>
            </aside>

            <main style={{ flex: 1, marginLeft: '260px', padding: '2rem' }}>
                <Outlet />
            </main>
        </div>
    );
};

export default Layout;
