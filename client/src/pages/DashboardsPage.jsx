import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Search, LayoutDashboard, Loader2, Sparkles } from 'lucide-react';
import dashboardService from '../services/dashboardService';
import DashboardCard from '../components/analytics/DashboardCard';
import DashboardForm from '../components/analytics/DashboardForm';
import TodayScheduleWidget from '../components/TodayScheduleWidget';
import './DashboardsPage.css';
import ConfirmModal from '../components/ConfirmModal';

const DashboardsPage = () => {
    const { t } = useTranslation();
    const [dashboards, setDashboards] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [managerName, setManagerName] = useState('Manager');
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [isPhysician] = useState(() => {
        try { return JSON.parse(localStorage.getItem('user'))?.userType === 'PHYSICIAN'; } catch { return false; }
    });

    useEffect(() => {
        fetchDashboards();

        // Load manager name from local storage
        const userStr = localStorage.getItem('user');
        if (userStr) {
            try {
                const user = JSON.parse(userStr);
                if (user.displayName || user.name) {
                    setManagerName(user.displayName || user.name);
                }
            } catch (e) {
                console.error('Failed to parse user data');
            }
        }
    }, []);

    const fetchDashboards = async () => {
        try {
            setLoading(true);
            const data = await dashboardService.getMyDashboards();
            setDashboards(data);
            setError(null);
        } catch (err) {
            console.error('Error fetching dashboards:', err);
            setError('Failed to load dashboards');
        } finally {
            setLoading(false);
        }
    };

    const handleCreateDashboard = async (formData) => {
        try {
            await dashboardService.createDashboard(formData);
            fetchDashboards();
            setShowCreateModal(false);
        } catch (error) {
            throw error;
        }
    };

    const handleDeleteDashboard = (id) => {
        setDeleteTarget(id);
    };

    const confirmDeleteDashboard = async () => {
        if (!deleteTarget) return;
        const id = deleteTarget;
        setDeleteTarget(null);
        try {
            await dashboardService.deleteDashboard(id);
            fetchDashboards();
        } catch (error) {
            console.error('Error deleting dashboard:', error);
        }
    };

    const filteredDashboards = dashboards.filter(dash =>
        dash.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (dash.description && dash.description.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    return (
        <div className="dashboards-container">
            {/* Executive Header */}
            <div className="dashboards-header">
                <div className="header-title-area">
                    <div className="header-cockpit-label">
                        <Sparkles size={14} />
                        <span>{t('dashboardsPage.cockpit')}</span>
                    </div>
                    <h1>{t('dashboardsPage.title')}</h1>
                    <p>{t('dashboardsPage.welcome', { name: managerName })}</p>
                </div>
                <button
                    onClick={() => setShowCreateModal(true)}
                    className="create-btn"
                >
                    <Plus size={20} />
                    <span>{t('dashboardsPage.createDashboard')}</span>
                </button>
            </div>

            {/* Search Section */}
            <div className="search-section">
                <div className="search-input-wrapper">
                    <Search className="search-icon-pos" size={18} />
                    <input
                        type="text"
                        placeholder={t('dashboardsPage.searchPlaceholder')}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="dash-search-input"
                    />
                </div>
            </div>

            {/* Today's Schedule Widget (G8) — Physician only */}
            {isPhysician && (
                <div style={{ marginBottom: '24px' }}>
                    <TodayScheduleWidget />
                </div>
            )}

            {/* Error Banner */}
            {error && (
                <div style={{
                    padding: '12px', backgroundColor: 'rgba(220,38,38,0.1)',
                    border: '1px solid rgba(220,38,38,0.3)', borderRadius: '8px',
                    color: '#fca5a5', marginBottom: '16px', fontSize: '0.9rem',
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                }}>
                    <span>{error}</span>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                        <button onClick={() => { setError(null); fetchDashboards(); }} style={{
                            padding: '6px 16px', background: 'var(--primary, #667eea)', color: '#fff',
                            border: 'none', borderRadius: '6px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: '600'
                        }}>Try Again</button>
                        <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', color: '#fca5a5', cursor: 'pointer', fontSize: '1.1rem' }}>×</button>
                    </div>
                </div>
            )}

            {/* Content Area */}
            {loading ? (
                <div className="dashboards-loading">
                    <Loader2 className="spinner" size={40} />
                    <p>{t('dashboardsPage.syncing')}</p>
                </div>
            ) : filteredDashboards.length > 0 ? (
                <div className="dashboards-grid">
                    {filteredDashboards.map(dashboard => (
                        <DashboardCard
                            key={dashboard.id}
                            dashboard={dashboard}
                            onDelete={() => handleDeleteDashboard(dashboard.id)}
                        />
                    ))}
                </div>
            ) : (
                <div className="empty-dashboards-container">
                    <div className="empty-icon-wrapper">
                        <LayoutDashboard size={48} />
                    </div>
                    <div>
                        <h3>{t('dashboardsPage.empty.title')}</h3>
                        <p>{t('dashboardsPage.empty.subtitle')}</p>
                    </div>
                    <button
                        onClick={() => setShowCreateModal(true)}
                        className="empty-create-btn"
                    >
                        <Plus size={20} />
                        <span>{t('dashboardsPage.empty.create')}</span>
                    </button>
                </div>
            )}

            {showCreateModal && (
                <DashboardForm
                    onSave={handleCreateDashboard}
                    onClose={() => setShowCreateModal(false)}
                />
            )}

            <ConfirmModal
                isOpen={!!deleteTarget}
                title="Delete Dashboard?"
                message="This dashboard and all its widgets will be permanently deleted. This action cannot be undone."
                confirmLabel="Delete Dashboard"
                onConfirm={confirmDeleteDashboard}
                onCancel={() => setDeleteTarget(null)}
            />
        </div>
    );
};

export default DashboardsPage;
