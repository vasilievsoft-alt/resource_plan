import React, { useState } from 'react';
import { Upload, FileDown, CheckCircle, AlertCircle, Loader2, ShieldCheck } from 'lucide-react';
import { adminApi } from '../api/client';

const Admin = () => {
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
        <div style={{ maxWidth: '800px', margin: '0 auto' }}>
            <div style={{ marginBottom: '2rem' }}>
                <h1 style={{ fontSize: '2rem', fontWeight: '800', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <ShieldCheck size={32} color="var(--accent-primary)" />
                    Администрирование
                </h1>
                <p style={{ color: 'var(--text-secondary)' }}>Управление системой и импорт данных</p>
            </div>

            <section style={{
                backgroundColor: 'var(--bg-secondary)',
                borderRadius: '16px',
                padding: '2rem',
                border: '1px solid var(--border-color)',
                boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)'
            }}>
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
        </div>
    );
};

export default Admin;
