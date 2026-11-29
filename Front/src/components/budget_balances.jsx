import eyeCloseIcon from "../assets/eye_close.svg";
import eyeOpenIcon from "../assets/eye_open.svg";
import "../styles/status.css";
import "../styles/category_card.css"
import "../styles/container.css"
import "../styles/card.css"

export default function BudgetBalances({
    loading, 
    stats, 
    getCategoryStatus, 
    hiddenCategories, 
    toggleCategory, 
    toggleAll,
    formatPeso,
    onOpenDeficitModal
}) {

    const allHidden = stats.categoryBalances.length > 0 && 
                      stats.categoryBalances.every(c => hiddenCategories[c.id]);

    return(
        <section className="dash-card">
            <div className="dash-card-head">
                <h2 className="container-header">Budget Balances</h2>
                <img 
                    src={allHidden ? eyeCloseIcon : eyeOpenIcon} 
                    alt="Toggle All" 
                    style={{ cursor: 'pointer', width: '20px', height: '20px' }} 
                    onClick={toggleAll}
                />
            </div>

            {loading && <p className="muted">Loading…</p>}
            {!loading && stats.categoryBalances.length === 0 && <p className="muted">No data yet.</p>}

            {!loading && stats.categoryBalances.length > 0 && (
                <div className="fund-grid">
                    {stats.categoryBalances.map((category) => {
                        const allocated = Number(category.allocated_amount || 0);
                        const spent = Number(category.spent_amount || 0);
                        const balance =(Number(category.balance || 0));
                        const percentage = allocated > 0 ? Math.min((spent / allocated) * 100, 100) : 0;
                        const status = getCategoryStatus(percentage);
                        const isCardHidden = hiddenCategories[category.id] === true;

                        return (
                            <div key={category.id} className="fund-card card">
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', borderBottom: '1px dashed #cbd5e1', paddingBottom: '8px' }}>
                                    <div className="fund-card-title card-title" style={{ margin: 0, padding: 0, border: 'none' }}>
                                        {category.name}
                                    </div>
                                    <img 
                                        src={isCardHidden ? eyeCloseIcon : eyeOpenIcon} 
                                        alt="Toggle" 
                                        style={{ cursor: 'pointer', width: '18px', height: '18px', opacity: 0.7 }} 
                                        className="card-title"
                                        onClick={() => toggleCategory(category.id)}
                                    />
                                </div>

                                <div className="fund-card-numbers">
                                    <div className="fund-number-row">
                                        <span className="fund-label card-label">Balance</span>
                                        <span 
                                            className={`fund-value card-value ${balance < 0 ? 'error' : ''}`}
                                            onClick={balance < 0 ? () => onOpenDeficitModal(category) : undefined}
                                        >
                                            {isCardHidden ? "***" : formatPeso(balance)}
                                        </span>
                                    </div>
                                    <div className="fund-number-row">
                                        <span className="fund-label card-label">Allocated</span>
                                        <span className="fund-value card-value">{isCardHidden ? "***" : formatPeso(allocated)}</span>
                                    </div>
                                    <div className="fund-number-row">
                                        <span className="fund-label card-label">Spent</span>
                                        <span className="fund-value card-value">{isCardHidden ? "***" : formatPeso(spent)}</span>
                                    </div>
                                </div>
                                <div className="fund-card-footer">
                                    <div className="fund-progress-wrap">
                                        <div className="fund-progress-bar" style={{ width: `${percentage}%` }}></div>
                                    </div>
                                    <div className="fund-footer-text">
                                        <span className="card-label">{percentage.toFixed(1)}% utilized</span>
                                        <span className={`fund-status ${
                                        status === "Critical" ? "error" : 
                                        status === "Excellent" ? "success" : 
                                        `fund-status-${status.toLowerCase()}`
                                    }`}>{status}</span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    )
}