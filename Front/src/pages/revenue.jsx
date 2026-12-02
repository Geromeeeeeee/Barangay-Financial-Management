import { useCallback, useEffect, useState } from 'react'
import BackButton from '../components/back_button'
import Revenue_Modal from '../components/revenue_modal'
import FileListModal from '../components/file_list_modal'
import useRevenue from '../custom_hooks/use_revenue'
import { useRole } from '../custom_hooks/use_role'
import useFilter from '../custom_hooks/use_filter'
import usePagination from '../custom_hooks/use_pagination'
import useFormat from '../custom_hooks/use_format'
import Filter from '../components/filter'
import Pagination from '../components/pagination'
import ReviewRecord from '../components/review_record_modal'
import CurrencyInput from '../components/currency_input'
import { useToast } from '../context/toast_context'
import '../styles/revenue.css'
import '../styles/expenditure.css'
import axios from 'axios'

const getManilaDate = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Manila',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date())

    const getPart = (type) =>
        parts.find(part => part.type === type).value

    return `${getPart('year')}-${getPart('month')}-${getPart('day')}`
}

export default function Revenue() {
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [viewFilesId, setViewFilesId] = useState(null)
    const [allocationReceipt, setAllocationReceipt] = useState(null)
    const [reviewItem, setReviewItem] = useState(null)
    const [currentPage, setCurrentPage] = useState(1)

    const {
        filters,
        months,
        years,
        updateFilter,
        clearFilters,
        filterParams
    } = useFilter({ setCurrentPage })

    const {
        revenues,
        unreleasedAnnualBudget,
        loading,
        error,
        refetch
    } = useRevenue(filterParams)

    const { isTreasurer, isSK, isAdmin, isSkChair } = useRole()
    const { peso, date } = useFormat()
    const { showToast } = useToast()

    const API_URL =
        import.meta.env.VITE_API_URL ||
        "http://localhost/Capstone/Back/endpoints/"

    const canRecord = isTreasurer || isSkChair

    const skFilteredRevenues = isSK
        ? revenues.filter(r =>
            (r.creator_role &&
                r.creator_role.toLowerCase().includes('sk')) ||
            (r.source &&
                r.source.toUpperCase().includes("SK")) ||
            (r.particular &&
                r.particular.toUpperCase().includes("SK"))
        )
        : revenues

    const {
        totalPages,
        displayedRecords,
        displayedTotal
    } = usePagination({
        currentPage,
        filters,
        records: skFilteredRevenues
    })

    const handleCloseModal = (open) => {
        setIsModalOpen(open)

        if (!open) refetch()
    }

    return (
        <div className="revenue-page">
            <BackButton />

            <header className="revenue-header">
                <div>
                    <h1>Revenues</h1>

                    <p className="revenue-sub">
                        {loading
                            ? "Loading…"
                            : `${skFilteredRevenues.length} record${skFilteredRevenues.length !== 1 ? "s" : ""}`}
                    </p>
                </div>

                {canRecord && (
                    <div>
                        <button
                            type="button"
                            className="revenue-open-btn"
                            onClick={() => setIsModalOpen(true)}
                        >
                            + Record Revenue
                        </button>
                    </div>
                )}
            </header>

            {error && (
                <div className="revenue-error">
                    {error}
                </div>
            )}

            <div className="revenue-card">
                <Filter
                    filters={filters}
                    updateFilter={updateFilter}
                    months={months}
                    years={years}
                    clearFilters={clearFilters}
                />

                {loading && (
                    <p className="muted">
                        Loading records…
                    </p>
                )}

                {!loading && skFilteredRevenues.length === 0 && (
                    <div className="revenue-empty">
                        <p>
                            No revenue records match the selected month and year.
                        </p>
                    </div>
                )}

                {!loading && skFilteredRevenues.length > 0 && (
                    <>
                        <table className="revenue-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Particulars</th>
                                    <th>Supporting Document</th>
                                    <th className="right">Amount</th>

                                    {isAdmin && (
                                        <th className="right">
                                            Status
                                        </th>
                                    )}

                                    {(isTreasurer || isSkChair) && (
                                        <th className="right">
                                            Actions
                                        </th>
                                    )}
                                </tr>
                            </thead>

                            <tbody>
                                {displayedRecords.map(r => (
                                    <tr key={r.id}>
                                        <td className="muted">
                                            {date(
                                                r.receipt_date ||
                                                r.created_at
                                            )}
                                        </td>

                                        <td style={{ fontWeight: '500' }}>
                                            {r.record_type === 'monthly_receipt' ? (
                                                <>
                                                    {r.source}{' '}

                                                    <span
                                                        style={{
                                                            fontSize: '0.8rem',
                                                            fontWeight: '400'
                                                        }}
                                                    >
                                                        (Monthly receipt)
                                                    </span>
                                                </>
                                            ) : (
                                                r.source
                                            )}
                                        </td>

                                        <td>
                                            {r.attachment_count > 0 ? (
                                                <button
                                                    type="button"
                                                    className="audit-file-link"
                                                    onClick={() =>
                                                        setViewFilesId(r.id)
                                                    }
                                                >
                                                    📎 View document
                                                    {Number(r.attachment_count) > 1
                                                        ? `s (${r.attachment_count})`
                                                        : ''}
                                                </button>
                                            ) : (
                                                <span className="muted">
                                                    —
                                                </span>
                                            )}
                                        </td>

                                        <td
                                            className="right amount"
                                            style={{ fontWeight: '600' }}
                                        >
                                            {peso(r.amount)}
                                        </td>

                                        {isAdmin && (
                                            <td className="right">
                                                {r.status === 'pending' ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            setReviewItem(r)
                                                        }
                                                        className="btn-primary"
                                                        style={{
                                                            padding: '6px 12px',
                                                            fontSize: '0.75rem',
                                                            background: '#f59e0b'
                                                        }}
                                                    >
                                                        Review
                                                    </button>
                                                ) : (
                                                    <span
                                                        className={`audit-pill ${
                                                            r.status === 'verified'
                                                                ? 'pill-green'
                                                                : 'pill-red'
                                                        }`}
                                                    >
                                                        {(r.status || 'unknown')
                                                            .charAt(0)
                                                            .toUpperCase() +
                                                            (r.status || 'unknown')
                                                                .slice(1)}
                                                    </span>
                                                )}
                                            </td>
                                        )}

                                        {(isTreasurer || isSkChair) && (
                                            <td className="right">
                                                {r.status === 'pending' ? (
                                                    <span
                                                        className="audit-pill"
                                                        style={{
                                                            background: '#fef3c7',
                                                            color: '#b45309'
                                                        }}
                                                    >
                                                        Pending
                                                    </span>
                                                ) : r.status === 'rejected' ? (
                                                    <span className="audit-pill pill-red">
                                                        Rejected
                                                    </span>
                                                ) : (
                                                    (isTreasurer || isSkChair) &&
                                                    r.record_type === 'monthly_receipt' && (
                                                        <button
                                                            type="button"
                                                            className="btn-primary"
                                                            style={{
                                                                padding: '6px 12px',
                                                                fontSize: '0.75rem',
                                                                background: '#eff6ff',
                                                                color: '#1e40af',
                                                                border: '1px solid #bfdbfe'
                                                            }}
                                                            onClick={() =>
                                                                setAllocationReceipt(r)
                                                            }
                                                        >
                                                            {Number(r.remaining_amount) <= 0
                                                                ? 'View Allocations'
                                                                : 'Allocate Funds'}
                                                        </button>
                                                    )
                                                )}
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>

                            <tfoot>
                                <tr>
                                    <td
                                        colSpan={4}
                                        className="right"
                                        style={{ fontWeight: '700' }}
                                    >
                                        Page Total ({displayedRecords.length} shown)
                                    </td>

                                    <td
                                        className="right amount"
                                        style={{ fontWeight: '700' }}
                                    >
                                        {peso(displayedTotal)}
                                    </td>

                                    <td></td>
                                </tr>
                            </tfoot>
                        </table>

                        <Pagination
                            setCurrentPage={setCurrentPage}
                            currentPage={currentPage}
                            totalPages={totalPages}
                        />
                    </>
                )}
            </div>

            {isModalOpen && canRecord && (
                <Revenue_Modal
                    setIsModalOpen={handleCloseModal}
                    unreleasedAnnualBudget={unreleasedAnnualBudget}
                />
            )}

            {viewFilesId && (
                <FileListModal
                    revenueId={viewFilesId}
                    onClose={() => setViewFilesId(null)}
                />
            )}

            {allocationReceipt && (
                <ReceiptAllocationModal
                    receipt={allocationReceipt}
                    apiUrl={API_URL}
                    showToast={showToast}
                    onClose={() => setAllocationReceipt(null)}
                    onSaved={refetch}
                    isSkChair={isSkChair}
                />
            )}

            {reviewItem && (
                <ReviewRecord
                    revenue={reviewItem}
                    onClose={() => setReviewItem(null)}
                    onRefresh={refetch}
                />
            )}
        </div>
    )
}

function ReceiptAllocationModal({
    receipt,
    apiUrl,
    onClose,
    onSaved,
    showToast,
    isSkChair
}) {
    const todayDate = getManilaDate()

    const [categories, setCategories] = useState([])
    const [history, setHistory] = useState([])
    const [itemType, setItemType] = useState('existing')
    const [subcategoryId, setSubcategoryId] = useState('')
    const [categoryId, setCategoryId] = useState('')
    const [name, setName] = useState('')
    const [amount, setAmount] = useState('')
    const [allocationDate, setAllocationDate] = useState(todayDate)
    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const load = useCallback(() =>
        Promise.all([
            axios.get(
                `${apiUrl}budget/categories.php`,
                { withCredentials: true }
            ),

            axios.get(
                `${apiUrl}budget/allocations.php?receipt_id=${receipt.id}`,
                { withCredentials: true }
            )
        ]).then(([categoryResponse, allocationResponse]) => {
            setCategories(categoryResponse.data.data || [])
            setHistory(allocationResponse.data.history || [])
        }).catch(requestError => {
            setError(
                requestError.response?.data?.message ||
                requestError.message
            )
        }),
        [apiUrl, receipt.id]
    )

    useEffect(() => {
        load()
    }, [load])

    const allowedCategories = categories.filter(category => {
        const catName = (category.name || '').toUpperCase()

        const isSKCategory =
            catName.includes('SK') ||
            catName.includes('SANGGUNIANG KABATAAN')

        if (isSkChair) {
            return isSKCategory
        }

        return !isSKCategory
    })

    const allocated = history.reduce(
        (total, allocation) =>
            total + Number(allocation.amount || 0),
        0
    )

    const remaining = Math.max(
        0,
        Number(receipt.amount) - allocated
    )

    const items = allowedCategories.flatMap(category =>
        (category.subcategories || [])
            .filter(item => item.is_active !== false)
            .map(item => ({
                ...item,
                category_name: category.name
            }))
    )

    const submit = async (event) => {
        event.preventDefault()
        setLoading(true)
        setError('')

        try {
            if (!allocationDate) {
                throw new Error(
                    'Please select an allocation date.'
                )
            }

            if (allocationDate < getManilaDate()) {
                throw new Error(
                    'The allocation date cannot be earlier than today.'
                )
            }

            const numericAmount = Number(amount)

            if (
                !Number.isFinite(numericAmount) ||
                numericAmount <= 0
            ) {
                throw new Error(
                    'Please enter a valid positive amount.'
                )
            }

            if (numericAmount > remaining) {
                throw new Error(
                    `The allocation cannot exceed the remaining balance of ${pesoValue(remaining)}.`
                )
            }

            await axios.post(
                `${apiUrl}budget/allocations.php`,
                {
                    revenue_id: receipt.id,
                    item_type: itemType,
                    subcategory_id: subcategoryId,
                    category_id: categoryId,
                    name,
                    amount,
                    allocation_date: allocationDate
                },
                {
                    withCredentials: true
                }
            )

            await load()
            onSaved()

            showToast(
                'Funds allocated successfully!',
                'success'
            )

            setItemType('existing')
            setSubcategoryId('')
            setCategoryId('')
            setName('')
            setAmount('')

        } catch (requestError) {
            const message =
                requestError.response?.data?.message ||
                requestError.message ||
                'Failed to allocate funds.'

            setError(message)
            showToast(message, 'error')

        } finally {
            setLoading(false)
        }
    }

    return (
        <div
            className="revenue-modal-background"
            onClick={onClose}
        >
            <div
                className="revenue-modal"
                onClick={(event) => event.stopPropagation()}
            >
                <h2>Manage Monthly Revenue</h2>

                {error && (
                    <div className="revenue-modal-error">
                        {error}
                    </div>
                )}

                <div className="expenditure-category-head">
                    <div className="fund-number-row">
                        <span className="fund-number-row">
                            Amount:
                        </span>

                        <span className="fund-value highlight">
                            {pesoValue(receipt.amount)}
                        </span>
                    </div>

                    <div className="fund-number-row">
                        <span className="fund-number-row">
                            Allocated:
                        </span>

                        <span className="fund-value highlight">
                            {pesoValue(allocated)}
                        </span>
                    </div>

                    <div className="fund-number-row">
                        <span className="fund-number-row">
                            Remaining:
                        </span>

                        <span className="fund-value highlight">
                            {pesoValue(remaining)}
                        </span>
                    </div>
                </div>

                {history.length > 0 && (
                    <section className="receipt-allocation-history">
                        <h3>Individual monthly allocations</h3>
                        <div className="receipt-allocation-history-list">
                            {history.map(allocation => (
                                <div
                                    className={`receipt-allocation-history-entry${allocation.unspent_warning ? ' unspent-warning' : ''}`}
                                    key={allocation.id}
                                >
                                    <div>
                                        <strong>
                                            {allocation.category_name} / {allocation.subcategory_name}
                                        </strong>
                                        <small>Allocated {allocation.allocation_date}</small>
                                        {allocation.unspent_warning && (
                                            <small className="receipt-allocation-warning-label">
                                                Unspent for over a month
                                            </small>
                                        )}
                                    </div>
                                    <span>{pesoValue(allocation.amount)} allocated</span>
                                    <span>{pesoValue(allocation.expenditure_amount)} spent</span>
                                    <span>{pesoValue(allocation.remaining_amount)} remaining</span>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {remaining > 0 && (
                    <form
                        onSubmit={submit}
                        className="revenue-form"
                    >
                        <label>
                            <span>Budget item</span>

                            <select
                                value={itemType}
                                onChange={(event) =>
                                    setItemType(event.target.value)
                                }
                            >
                                <option value="existing">
                                    Existing item
                                </option>

                                <option value="new">
                                    Create new item
                                </option>
                            </select>
                        </label>

                        {itemType === 'existing' ? (
                            <label>
                                <span>Existing item</span>

                                <select
                                    value={subcategoryId}
                                    onChange={(event) =>
                                        setSubcategoryId(event.target.value)
                                    }
                                    required
                                >
                                    <option value="">
                                        Select item
                                    </option>

                                    {items.map(item => (
                                        <option
                                            key={item.id}
                                            value={item.id}
                                        >
                                            {item.category_name} / {item.name}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        ) : (
                            <>
                                <label>
                                    <span>Major category</span>

                                    <select
                                        value={categoryId}
                                        onChange={(event) =>
                                            setCategoryId(event.target.value)
                                        }
                                        required
                                    >
                                        <option value="">
                                            Select category
                                        </option>

                                        {allowedCategories.map(category => (
                                            <option
                                                key={category.id}
                                                value={category.id}
                                            >
                                                {category.name}
                                            </option>
                                        ))}
                                    </select>
                                </label>

                                <label>
                                    <span>New item name</span>

                                    <input
                                        value={name}
                                        onChange={(event) =>
                                            setName(event.target.value)
                                        }
                                        required
                                    />
                                </label>
                            </>
                        )}

                        <label>
                            <span>Allocation date</span>

                            <input
                                name="allocation_date"
                                type="date"
                                value={allocationDate}
                                min={todayDate}
                                onChange={(event) =>
                                    setAllocationDate(event.target.value)
                                }
                                required
                            />

                            <small className="muted">
                                Allocations can be scheduled for today or a future date.
                            </small>
                        </label>

                        <label>
                            <span>Amount (₱)</span>

                            <CurrencyInput
                                name="amount"
                                value={amount}
                                onChange={setAmount}
                                min={0.01}
                                max={remaining}
                            />

                            <small className="muted">
                                Available to allocate: {pesoValue(remaining)}
                            </small>
                        </label>

                        <div className="revenue-modal-actions">
                            <button
                                type="button"
                                className="btn-cancel"
                                onClick={onClose}
                            >
                                Close
                            </button>

                            <button
                                type="submit"
                                className="btn-save"
                                disabled={loading}
                            >
                                {loading
                                    ? 'Saving...'
                                    : 'Save allocation'}
                            </button>
                        </div>
                    </form>
                )}

                {remaining <= 0 && (
                    <p className="muted">
                        Fully allocated. No additional allocation is available.
                    </p>
                )}
            </div>
        </div>
    )
}

function pesoValue(value) {
    return `₱${Number(value || 0).toLocaleString('en-PH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`
}