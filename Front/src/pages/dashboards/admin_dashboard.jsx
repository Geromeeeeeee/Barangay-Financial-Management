import { useState } from "react";
import "../../styles/dashboard.css";
import "../../styles/admin_dashboard.css";
import "../../styles/treasurer_dashboard.css";
import DashboardChart from "../../components/dashboard_chart";
import {
    StatCard,
    DashboardHero
} from "../../components/dashboard_widgets";
import { useDashboardStats } from "../../custom_hooks/use_dashboard_stats";
import RecentActivity from "../../components/recent_activity";
import BudgetBalances from "../../components/budget_balances";
import BudgetBalancesChartCards from "../../components/budget_balances_chart_card";
import AnnualBudgetReleaseSection from "../../components/annual_budget_release_section";
import BalanceModal from "../../components/balance_modal";

export default function AdminDashboard({ user }) {
    const [isModalOpen, setIsmodalOpen] = useState(false);
    const [selectedDeficitCategory, setSelectedDeficitCategory] = useState(null);
    const { stats, loading, error, refresh } = useDashboardStats();

    const [activityType, setActivityType] = useState("revenue");
    const [hiddenCategories, setHiddenCategories] = useState({});
    const [budgetViewMode, setBudgetViewMode] = useState("cards");

    const categories = stats.categoryBalances || [];

    const toggleCategory = (id) => {
        setHiddenCategories(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    const toggleAll = () => {
        const allHidden =
            categories.length > 0 &&
            categories.every(
                category => hiddenCategories[category.id]
            );

        if (allHidden) {
            setHiddenCategories({});
        } else {
            setHiddenCategories(
                Object.fromEntries(
                    categories.map(category => [
                        category.id,
                        true
                    ])
                )
            );
        }
    };

    const isFullyHidden =
        categories.length > 0 &&
        categories.every(
            category => hiddenCategories[category.id]
        );

    const formatPeso = (value) =>
        "₱" + Number(value || 0).toLocaleString("en-PH", {
            minimumFractionDigits: 2
        });

    const selectedActivity =
        activityType === "revenue"
            ? (stats.recentActivity || []).slice(0, 2)
            : (stats.recentExpenditures || []).slice(0, 2);

    const getCategoryStatus = (percentage) => {
        if (percentage >= 75) return "Critical";
        if (percentage >= 50) return "Warning";
        if (percentage >= 20) return "Good";
        return "Excellent";
    };

    const openDeficitModal = (category) => {
        if (Number(category.balance) < 0) {
            setSelectedDeficitCategory(category);
            setIsmodalOpen(true);
        }
    };

    return (
        <div className="dashboard-page admin-view">
            {error && (
                <div className="alert alert-error">
                    {error}
                </div>
            )}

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

                <RecentActivity
                    activityType={activityType}
                    refresh={refresh}
                    loading={loading}
                    selectedActivity={selectedActivity}
                    setActivityType={setActivityType}
                />
            </div>

            <section className="stat-grid">
                <StatCard
                    Icon="₱"
                    label="Total Revenue"
                    value={
                        loading
                            ? "…"
                            : isFullyHidden
                                ? "***"
                                : formatPeso(stats.totalRevenue)
                    }
                    trend="All time collection"
                    accent="green"
                />

                <StatCard
                    Icon="₱"
                    label="Annual Income"
                    value={
                        loading
                            ? "…"
                            : isFullyHidden
                                ? "***"
                                : formatPeso(stats.totalAnnualIncome)
                    }
                    trend="NTA + Local Income"
                    accent="blue"
                />

                <StatCard
                    Icon="₱"
                    label="Total Allocated"
                    value={
                        loading
                            ? "…"
                            : isFullyHidden
                                ? "***"
                                : formatPeso(stats.totalAllocated)
                    }
                    trend="All major categories"
                    accent="purple"
                />

                <StatCard
                    Icon="₱"
                    label="Total Expenditures"
                    value={
                        loading
                            ? "…"
                            : isFullyHidden
                                ? "***"
                                : formatPeso(stats.totalExpenditures)
                    }
                    trend="Recorded spending"
                    accent="red"
                />

                <StatCard
                    Icon="₱"
                    label="Total Remaining"
                    value={
                        loading
                            ? "…"
                            : isFullyHidden
                                ? "***"
                                : formatPeso(stats.totalRemaining)
                    }
                    trend="Category balances"
                    accent="amber"
                />
            </section>

            <div className="budget-view-section">
                <div
                    className="budget-view-toggle"
                    role="group"
                    aria-label="Budget balance display"
                >
                    <button
                        type="button"
                        className={
                            budgetViewMode === "cards"
                                ? "active"
                                : ""
                        }
                        aria-pressed={budgetViewMode === "cards"}
                        onClick={() => setBudgetViewMode("cards")}
                    >
                        Numeric
                    </button>

                    <button
                        type="button"
                        className={
                            budgetViewMode === "stats"
                                ? "active"
                                : ""
                        }
                        aria-pressed={budgetViewMode === "stats"}
                        onClick={() => setBudgetViewMode("stats")}
                    >
                        Chart
                    </button>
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
                        onOpenDeficitModal={openDeficitModal}
                    />
                ) : (
                    <BudgetBalancesChartCards
                        loading={loading}
                        stats={stats}
                        hiddenCategories={hiddenCategories}
                        toggleCategory={toggleCategory}
                        toggleAll={toggleAll}
                        formatPeso={formatPeso}
                        onOpenDeficitModal={openDeficitModal}
                    />
                )}
            </div>

            <AnnualBudgetReleaseSection
                stats={stats}
                loading={loading}
                formatPeso={formatPeso}
                isVisible={!isFullyHidden}
            />

            <DashboardChart />
        </div>
    );
}