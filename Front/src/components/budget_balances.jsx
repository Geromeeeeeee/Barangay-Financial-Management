import { useState } from "react";
import { Eye, EyeOff, ChevronDown } from "lucide-react";
import "../styles/status.css";
import "../styles/category_card.css";
import "../styles/container.css";
import "../styles/card.css";
import "../styles/budget_balances.css";

export default function BudgetBalances({
    loading,
    stats,
    hiddenCategories,
    toggleCategory,
    toggleAll,
    formatPeso,
    onOpenDeficitModal
}) {
    const [expandedCategories, setExpandedCategories] = useState({});

    const categories = stats?.categoryBalances ?? [];

    const allHidden =
        categories.length > 0 &&
        categories.every(category => hiddenCategories[category.id]);

    const toggleBreakdown = (id) => {
        setExpandedCategories(prev => ({
            ...prev,
            [id]: !prev[id]
        }));
    };

    return (
        <section className="dash-card budget-balances-section">
            <div className="dash-card-head">
                <h2 className="container-header">
                    Budget Balances
                </h2>

                <button
                    type="button"
                    className="budget-visibility-btn"
                    onClick={toggleAll}
                    title={allHidden ? "Show all balances" : "Hide all balances"}
                    aria-label={allHidden ? "Show all balances" : "Hide all balances"}
                >
                    {allHidden ? (
                        <EyeOff size={20} />
                    ) : (
                        <Eye size={20} />
                    )}
                </button>
            </div>

            {loading && (
                <p className="muted">Loading…</p>
            )}

            {!loading && categories.length === 0 && (
                <p className="muted">No data yet.</p>
            )}

            {!loading && categories.length > 0 && (
                <div className="budget-category-grid">
                    {categories.map(category => {
                        const allocated = Number(
                            category.allocated_amount || 0
                        );

                        const spent = Number(
                            category.spent_amount || 0
                        );

                        const balance = Number(
                            category.balance || 0
                        );

                        const percentage =
                            allocated > 0
                                ? (spent / allocated) * 100
                                : 0;

                        const barPercentage = Math.max(
                            0,
                            Math.min(percentage, 100)
                        );

                        const remainingPercentage = Math.max(
                            0,
                            Math.min(100 - percentage, 100)
                        );

                        const isCardHidden =
                            hiddenCategories[category.id] === true;

                        const isExpanded =
                            expandedCategories[category.id] === true;

                        const hasDeficit = balance < 0;

                        return (
                            <div
                                key={category.id}
                                className="budget-category-card"
                            >
                                <div className="budget-card-header">
                                    <h3 className="budget-category-name">
                                        {category.name}
                                    </h3>

                                    <button
                                        type="button"
                                        className="budget-visibility-btn"
                                        onClick={() => toggleCategory(category.id)}
                                        title={
                                            isCardHidden
                                                ? "Show balance"
                                                : "Hide balance"
                                        }
                                        aria-label={
                                            `${isCardHidden ? "Show" : "Hide"} ${category.name} balance`
                                        }
                                    >
                                        {isCardHidden ? (
                                            <EyeOff size={18} />
                                        ) : (
                                            <Eye size={18} />
                                        )}
                                    </button>
                                </div>

                                <div className="budget-chart">
                                    <div className="budget-chart-labels">
                                        {isCardHidden ? (
                                            <span>Amounts hidden</span>
                                        ) : allocated <= 0 ? (
                                            <span>No allocation</span>
                                        ) : (
                                            <>
                                                <span className="budget-utilized-label">
                                                    {percentage.toFixed(1)}% utilized
                                                </span>

                                                <span>
                                                    {remainingPercentage.toFixed(1)}% remaining
                                                </span>
                                            </>
                                        )}
                                    </div>

                                    <div
                                        className="budget-chart-track"
                                        aria-hidden="true"
                                    >
                                        {!isCardHidden && allocated > 0 && (
                                            <div
                                                className={`budget-chart-fill ${
                                                    hasDeficit
                                                        ? "budget-chart-deficit"
                                                        : ""
                                                }`}
                                                style={{
                                                    width: `${barPercentage}%`
                                                }}
                                            />
                                        )}
                                    </div>
                                </div>

                                <div className="budget-balance-summary">
                                    <span className="budget-balance-label">
                                        Available balance
                                    </span>

                                    {hasDeficit && !isCardHidden ? (
                                        <button
                                            type="button"
                                            className="budget-balance-value budget-deficit-value"
                                            onClick={() =>
                                                onOpenDeficitModal(category)
                                            }
                                        >
                                            {formatPeso(balance)}
                                        </button>
                                    ) : (
                                        <strong className="budget-balance-value">
                                            {isCardHidden
                                                ? "***"
                                                : formatPeso(balance)}
                                        </strong>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    className="budget-breakdown-btn"
                                    onClick={() =>
                                        toggleBreakdown(category.id)
                                    }
                                    aria-expanded={isExpanded}
                                >
                                    <span>
                                        {isExpanded
                                            ? "Hide breakdown"
                                            : "View breakdown"}
                                    </span>

                                    <ChevronDown
                                        size={16}
                                        className={
                                            isExpanded ? "expanded" : ""
                                        }
                                    />
                                </button>

                                {isExpanded && (
                                    <div className="budget-breakdown">
                                        <div className="budget-breakdown-row">
                                            <span>Allocated</span>

                                            <strong>
                                                {isCardHidden
                                                    ? "***"
                                                    : formatPeso(allocated)}
                                            </strong>
                                        </div>

                                        <div className="budget-breakdown-row">
                                            <span>Spent</span>

                                            <strong>
                                                {isCardHidden
                                                    ? "***"
                                                    : formatPeso(spent)}
                                            </strong>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}