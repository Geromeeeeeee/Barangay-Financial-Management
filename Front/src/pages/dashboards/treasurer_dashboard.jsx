import { useState } from "react";
import "../../styles/dashboard.css";
import "../../styles/treasurer_dashboard.css";
import DashboardChart from "../../components/dashboard_chart";
import {
    IconReceipt,
    IconBank,
    StatCard,
    DashboardHero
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
        const allHidden =
            stats.categoryBalances.length > 0 &&
            stats.categoryBalances.every(
                category => hiddenCategories[category.id]
            );

        if (allHidden) {
            setHiddenCategories({});
        } else {
            const allHiddenState = {};

            stats.categoryBalances.forEach(category => {
                allHiddenState[category.id] = true;
            });

            setHiddenCategories(allHiddenState);
        }
    };

    const selectedActivity =
        activityType === "revenue"
            ? stats.recentActivity
            : stats.recentExpenditures;

    const getCategoryStatus = (percentage) => {
        if (percentage >= 75) return "Critical";
        if (percentage >= 50) return "Warning";
        if (percentage >= 20) return "Good";
        return "Excellent";
    };

    const formatPeso = (n) =>
        "₱" + Number(n || 0).toLocaleString("en-PH", {
            minimumFractionDigits: 2
        });

    const openDeficitModal = (category) => {
        setSelectedDeficitCategory(category);
        setIsmodalOpen(true);
    };

    return (
        <div className="dashboard-page treasurer-view">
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
                            : formatPeso(stats.totalRevenue)
                    }
                    trend="All time collection"
                    accent="green"
                />

                <StatCard
                    Icon="₱"
                    label="This Month"
                    value={
                        loading
                            ? "…"
                            : formatPeso(stats.revenueThisMonth)
                    }
                    trend="Current month"
                    accent="blue"
                />

                <StatCard
                    Icon={IconReceipt}
                    label="Total Records"
                    value={
                        loading
                            ? "…"
                            : stats.totalRecords
                    }
                    trend="All entries"
                    accent="purple"
                />

                <StatCard
                    Icon={IconBank}
                    label="This Month's Records"
                    value={
                        loading
                            ? "…"
                            : stats.recordsThisMonth
                    }
                    trend="New entries"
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
                isVisible={true}
            />

            <DashboardChart />
        </div>
    );
}