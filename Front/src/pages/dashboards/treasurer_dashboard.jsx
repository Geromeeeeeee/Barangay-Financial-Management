import { useState } from "react";
import "../../styles/dashboard.css";
import "../../styles/treasurer_dashboard.css";
import DashboardChart from "../../components/dashboard_chart";
import {
    IconReceipt, IconBank,
    StatCard, DashboardHero,
} from "../../components/dashboard_widgets";
import { useTreasurerStats } from "../../custom_hooks/use_treasurer_stats";
import RecentActivity from "../../components/recent_activity";
import BudgetBalances from "../../components/budget_balances";
import BudgetBalancesChartCards from "../../components/budget_balances_chart_card";
import AnnualBudgetReleaseSection from "../../components/annual_budget_release_section";
import BalanceModal from "../../components/balance_modal";

export default function TreasurerDashboard({ user }) {
    const [isModalOpen, setIsmodalOpen] = useState(false);
    const [selectedDeficitCategory, setSelectedDeficitCategory] = useState(null);
    const { stats, loading, error, refresh } = useTreasurerStats();
    const [activityType, setActivityType] = useState("revenue");
    const [hiddenCategories, setHiddenCategories] = useState({});
    
    const [budgetViewMode, setBudgetViewMode] = useState("cards"); 

    const toggleCategory = (id) => {
        setHiddenCategories(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    const toggleAll = () => {
        const allHidden = stats.categoryBalances.length > 0 && 
                          stats.categoryBalances.every(c => hiddenCategories[c.id]);

        if (allHidden) {
            setHiddenCategories({});
        } else {
            const allHiddenState = {};
            stats.categoryBalances.forEach(c => allHiddenState[c.id] = true);
            setHiddenCategories(allHiddenState);
        }
    };
    
    const selectedActivity = activityType === "revenue"
        ? stats.recentActivity
        : stats.recentExpenditures;

    const getCategoryStatus = (percentage) => {
        if (percentage >= 75) return "Critical";
        if (percentage >= 50) return "Warning";
        if (percentage >= 20) return "Good";
        return "Excellent";
    };

    const formatPeso = (n) =>
        "₱" + Number(n || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 });

    return (
        <div className="dashboard-page treasurer-view">
            {error && <div className="alert alert-error">{error}</div>}
            {isModalOpen && (
                <BalanceModal 
                    onClose={() => { 
                        setIsmodalOpen(false); 
                        setSelectedDeficitCategory(null); 
                    }} 
                    category={selectedDeficitCategory}
                    formatPeso={formatPeso}
                />
            )}

            <div className="top-split-layout">
                <div className="hero-wrapper">
                    <DashboardHero user={user} />
                </div>

                <RecentActivity activityType={activityType} refresh={refresh} loading={loading} selectedActivity={selectedActivity} setActivityType={setActivityType}/>
            </div>

            <section className="stat-grid">
                <StatCard
                    Icon="₱"
                    label="Total Revenue"
                    value={loading ? "…" : formatPeso(stats.totalRevenue)}
                    trend="All time collection"
                    accent="green"
                />
                <StatCard
                    Icon="₱"
                    label="This Month"
                    value={loading ? "…" : formatPeso(stats.revenueThisMonth)}
                    trend="Current month"
                    accent="blue"
                />
                <StatCard
                    Icon={IconReceipt}
                    label="Total Records"
                    value={loading ? "…" : stats.totalRecords}
                    trend="All entries"
                    accent="purple"
                />
                <StatCard
                    Icon={IconBank}
                    label="This Month's Records"
                    value={loading ? "…" : stats.recordsThisMonth}
                    trend="New entries"
                    accent="amber"
                />
            </section>

            <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "-0.5rem" }}>
                <div className="view-toggle-group" style={{ display: "flex", gap: "0.25rem", background: "var(--card-bg, #f3f4f6)", padding: "4px", borderRadius: "8px" }}>
                    <button
                        type="button"
                        onClick={() => setBudgetViewMode("cards")}
                        className={`btn-subtle ${budgetViewMode === "cards" ? "active" : ""}`}
                        style={{
                            padding: "4px 10px",
                            borderRadius: "6px",
                            border: "none",
                            background: budgetViewMode === "cards" ? "white" : "transparent",
                            cursor: "pointer",
                            fontWeight: budgetViewMode === "cards" ? "600" : "400",
                            boxShadow: budgetViewMode === "cards" ? "0 1px 3px rgba(0,0,0,0.1)" : "none"
                        }}
                    >
                        Numeric
                    </button>
                    <button
                        type="button"
                        onClick={() => setBudgetViewMode("stats")}
                        className={`btn-subtle ${budgetViewMode === "stats" ? "active" : ""}`}
                        style={{
                            padding: "4px 10px",
                            borderRadius: "6px",
                            border: "none",
                            background: budgetViewMode === "stats" ? "white" : "transparent",
                            cursor: "pointer",
                            fontWeight: budgetViewMode === "stats" ? "600" : "400",
                            boxShadow: budgetViewMode === "stats" ? "0 1px 3px rgba(0,0,0,0.1)" : "none"
                        }}
                    >
                        Chart
                    </button>
                </div>
            </div>

            {budgetViewMode === "cards" ? (
                <BudgetBalances 
                    loading={loading} 
                    stats={stats} 
                    getCategoryStatus={getCategoryStatus} 
                    hiddenCategories={hiddenCategories} 
                    toggleCategory={toggleCategory} 
                    toggleAll={toggleAll}
                    formatPeso={formatPeso}
                    onOpenDeficitModal={(category) => {
                        setSelectedDeficitCategory(category);
                        setIsmodalOpen(true);
                    }} 
                />
            ) : (
                <BudgetBalancesChartCards 
                    loading={loading}
                    stats={stats}
                    hiddenCategories={hiddenCategories}
                    toggleCategory={toggleCategory}
                    toggleAll={toggleAll}
                    formatPeso={formatPeso}
                    onOpenDeficitModal={(category) => {
                        setSelectedDeficitCategory(category);
                        setIsmodalOpen(true);
                    }}
                />
            )}

            <AnnualBudgetReleaseSection stats={stats} loading={loading} formatPeso={formatPeso} isVisible={true} />

            <DashboardChart />
        </div>
    );
}