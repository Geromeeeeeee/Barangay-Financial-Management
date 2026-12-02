import { useState } from 'react'
import '../styles/container.css'
import '../styles/card.css'
import '../styles/dashboard.css'

export default function AnnualBudgetReleaseSection({ stats, loading, formatPeso, isVisible = true }) {
    const [isUnspentModalOpen, setIsUnspentModalOpen] = useState(false)
    const value = (key) => (loading ? "…" : (isVisible ? formatPeso(stats[key]) : "***"));
    const percentage = (key) => `${Math.min(100, Math.max(0, Number(stats[key] || 0))).toFixed(1)}%`;
    const unspentAllocations = Array.isArray(stats.unspentAllocationsOverMonth)
        ? stats.unspentAllocationsOverMonth
        : [];

    return (
        <section className="dash-card annual-release-section">
            <div className="dash-card-head">
                <h2 className='container-header'>Annual Budget Release and Utilization</h2>
                <span className="annual-release-year">{stats.fiscalYear || new Date().getFullYear()}</span>
            </div>
            <div className="annual-release-grid">
                <div>
                    <span className='card-label'>Annual approved budget</span>
                    <strong className='card-value'>{value("annualApprovedBudget")}</strong>
                </div>
                <div>
                    <span className='card-label'>Monthly receipts</span>
                    <strong className='card-value'>{value("totalMonthlyReceipts")}</strong>
                </div>
                <div>
                    <span className='card-label'>Unreleased annual budget</span>
                    <strong className='card-value'>{value("unreleasedAnnualBudget")}</strong>
                </div>
                <div>
                    <span className='card-label'>Annual expenditures</span>
                    <strong className='card-value'>{value("totalAnnualExpenditures")}</strong>
                </div>
            </div>
            <div className="annual-progress-row">
                <div className="annual-progress-label card-label"><span>Release progress</span><b>{loading ? "…" : percentage("releasePercentage")}</b></div>
                <div className="annual-progress-track"><div className="annual-progress-fill release" style={{ width: `${Math.min(100, Math.max(0, Number(stats.releasePercentage || 0)))}%` }} /></div>
            </div>
            <div className="annual-progress-row">
                <div className="annual-progress-label card-label"><span>Annual utilization</span><b>{loading ? "…" : percentage("annualUtilizationPercentage")}</b></div>
                <div className="annual-progress-track"><div className="annual-progress-fill utilization" style={{ width: `${Math.min(100, Math.max(0, Number(stats.annualUtilizationPercentage || 0)))}%` }} /></div>
            </div>
            <div className="annual-release-balances" style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                textAlign: 'center'
            }}>
                <div><span>Received but unspent</span><strong>{value("receivedButUnspent")}</strong></div>
                <div><span>Unallocated receipts</span><strong>{value("unallocatedReceiptBalance")}</strong></div>
                <div><span>Allocated but unspent</span><strong>{value("allocatedButUnspentBalance")}</strong></div>
            </div>
            {unspentAllocations.length > 0 && (
                <button
                    type="button"
                    className="annual-unspent-warning-summary"
                    onClick={() => setIsUnspentModalOpen(true)}
                    aria-haspopup="dialog"
                    aria-expanded={isUnspentModalOpen}
                >
                    <span className="annual-unspent-warning-icon" aria-hidden="true">!</span>
                    <span>
                        <strong>Unspent Funds</strong>
                        <span>{unspentAllocations.length} allocation{unspentAllocations.length === 1 ? '' : 's'} need attention</span>
                    </span>
                    <span className="annual-unspent-warning-chevron" aria-hidden="true">›</span>
                </button>
            )}
            {isUnspentModalOpen && (
                <div
                    className="logout-modal-backdrop"
                    onClick={() => setIsUnspentModalOpen(false)}
                >
                    <section
                        className="logout-modal annual-unspent-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="annual-unspent-modal-title"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="annual-unspent-modal-header">
                            <h2 id="annual-unspent-modal-title">Unspent Monthly Allocations</h2>
                            <button
                                type="button"
                                className="btn-outline annual-unspent-close"
                                onClick={() => setIsUnspentModalOpen(false)}
                            >
                                Close
                            </button>
                        </div>
                        <div className="annual-unspent-modal-list">
                            {unspentAllocations.map((allocation) => (
                                <article className="annual-unspent-allocation" key={allocation.id}>
                                    <div className="annual-unspent-allocation-details">
                                        <strong>{allocation.subcategory_name}</strong>
                                        <span>Category: {allocation.category_name}</span>
                                        {allocation.receipt_source && <span>Receipt: {allocation.receipt_source}</span>}
                                        <span>Allocated: {allocation.allocation_date}</span>
                                    </div>
                                    <div className="annual-unspent-allocation-amount">
                                        <span>Original amount</span>
                                        <strong>{isVisible ? formatPeso(allocation.amount) : "***"}</strong>
                                    </div>
                                    <div className="annual-unspent-allocation-amount">
                                        <span>Spent</span>
                                        <strong>{isVisible ? formatPeso(allocation.expenditure_amount) : "***"}</strong>
                                    </div>
                                    <div className="annual-unspent-allocation-amount">
                                        <span>Remaining</span>
                                        <strong>{isVisible ? formatPeso(allocation.remaining_amount) : "***"}</strong>
                                    </div>
                                </article>
                            ))}
                        </div>
                    </section>
                </div>
            )}
        </section>
    );
}
