
import React, { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, Users, Briefcase, GitPullRequest, Layers, LogOut, User, Shield, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Layout = () => {
    const { user, logout, isAdmin, roleLabel } = useAuth();
    const [collapsed, setCollapsed] = useState(false);

    const navItems = [
        { to: '/', icon: <LayoutDashboard size={20} />, label: 'Главная' },
        { to: '/projects', icon: <Briefcase size={20} />, label: 'Проекты' },
        { to: '/employees', icon: <Users size={20} />, label: 'Сотрудники' },
        { to: '/departments', icon: <Layers size={20} />, label: 'Отделы' },
        { to: '/wbs', icon: <GitPullRequest size={20} />, label: 'WBS & Задачи' },
    ];

    // Раздел администрирования доступен только админу
    if (isAdmin) {
        navItems.push({ to: '/admin', icon: <Shield size={20} />, label: 'Администрирование' });
    }

    const sidebarWidth = collapsed ? '70px' : '260px';

    return (
        <div style={{ display: 'flex', minHeight: '100vh' }}>
            <aside style={{
                width: sidebarWidth,
                backgroundColor: 'var(--bg-secondary)',
                borderRight: '1px solid var(--border-color)',
                padding: '1.5rem 0.75rem',
                position: 'fixed',
                height: '100vh',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                transition: 'width 0.3s ease',
                zIndex: 100
            }}>
                <div style={{ marginBottom: '2rem', display: 'flex', alignItems: 'center', gap: '0.75rem', justifyContent: collapsed ? 'center' : 'flex-start', paddingLeft: collapsed ? 0 : '0.5rem' }}>
                    <div style={{ minWidth: '32px', width: '32px', height: '32px', background: 'linear-gradient(135deg, var(--accent-primary), var(--accent-secondary))', borderRadius: '8px' }}></div>
                    {!collapsed && <h2 style={{ fontSize: '1.25rem', fontWeight: '700', whiteSpace: 'nowrap' }}>ResourcePlan</h2>}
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
                                padding: '0.75rem 0.75rem',
                                borderRadius: '8px',
                                color: isActive ? 'white' : 'var(--text-secondary)',
                                backgroundColor: isActive ? 'var(--accent-primary)' : 'transparent',
                                fontWeight: isActive ? 600 : 500,
                                textDecoration: 'none',
                                transition: 'all 0.2s',
                                justifyContent: collapsed ? 'center' : 'flex-start'
                            })}
                            title={collapsed ? item.label : ''}
                        >
                            {item.icon}
                            {!collapsed && <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.label}</span>}
                        </NavLink>
                    ))}
                </nav>

                {/* Toggle Button */}
                <button
                    onClick={() => setCollapsed(!collapsed)}
                    style={{
                        margin: '1rem 0',
                        background: 'transparent',
                        border: '1px solid var(--border-color)',
                        borderRadius: '8px',
                        padding: '0.5rem',
                        cursor: 'pointer',
                        color: 'var(--text-secondary)',
                        alignSelf: 'center'
                    }}
                >
                    {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                </button>

                {/* User Info & Logout */}
                <div style={{
                    borderTop: '1px solid var(--border-color)',
                    paddingTop: '1rem',
                    marginTop: '0.5rem'
                }}>
                    {!collapsed ? (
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
                                justifyContent: 'center',
                                flexShrink: 0
                            }}>
                                <User size={18} color="white" />
                            </div>
                            <div style={{ overflow: 'hidden' }}>
                                <div style={{ fontWeight: '600', fontSize: '0.9rem', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{user?.login || 'User'}</div>
                                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                    {roleLabel}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1rem' }} title={user?.login}>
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
                        </div>
                    )}

                    <button
                        onClick={logout}
                        style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: collapsed ? 0 : '0.5rem',
                            padding: '0.75rem',
                            background: 'transparent',
                            border: '1px solid var(--border-color)',
                            borderRadius: '8px',
                            color: 'var(--text-secondary)',
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                        }}
                        title={collapsed ? "Выйти" : ""}
                        onMouseOver={(e) => e.currentTarget.style.borderColor = 'var(--accent-danger)'}
                        onMouseOut={(e) => e.currentTarget.style.borderColor = 'var(--border-color)'}
                    >
                        <LogOut size={18} />
                        {!collapsed && "Выйти"}
                    </button>
                </div>
            </aside>

            <main style={{ flex: 1, marginLeft: sidebarWidth, padding: '2rem', transition: 'margin-left 0.3s ease', maxWidth: `calc(100vw - ${sidebarWidth})` }}>
                <Outlet />
            </main>
        </div>
    );
};

export default Layout;
