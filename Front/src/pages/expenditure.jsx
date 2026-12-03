import { useCallback, useEffect, useState } from "react";
import { Paperclip } from "lucide-react";
import axios from "axios";
import BackButton from "../components/back_button";
import ExpenditureModal from "../components/expenditure_modal";
import FileListModal from "../components/file_list_modal";
import CurrencyInput from "../components/currency_input";
import useExpenditure from "../custom_hooks/use_expenditure";
import useFormat from "../custom_hooks/use_format";
import useBudgetCategories from "../custom_hooks/use_budget_categories";
import { useRole } from "../custom_hooks/use_role";
import useFilter from "../custom_hooks/use_filter";
import usePagination from "../custom_hooks/use_pagination";
import Filter from "../components/filter";
import { useToast } from "../context/toast_context";
import Pagination from "../components/pagination";
import ReviewRecord from "../components/review_record_modal";
import "../styles/expenditure.css";
import "../styles/category_card.css";
import "../styles/treasurer_dashboard.css";
import "../styles/expenditure_reserve.css";
import "../styles/expenditure_table.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost/Capstone/Back/endpoints/";

const toCents = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(number * 100) : 0;
};

const allocationBalance = (allocation) =>
    toCents(allocation.amount) - toCents(allocation.expenditure_amount);

const allocationExcess = (allocation) =>
    Math.max(0, -allocationBalance(allocation));

const getAllocationPeriod = (allocation) =>
    String(allocation.allocation_date || "").slice(0, 7);

export default function Expenditure() {
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);
    const [viewFile, setViewFile] = useState(null);
    const [subcategoryForm, setSubcategoryForm] = useState(null);
    const [monthlyAllocations, setMonthlyAllocations] = useState([]);
    const [allocationError, setAllocationError] = useState("");
    const [allocationsLoading, setAllocationsLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [reviewItem, setReviewItem] = useState(null);

    const { showToast } = useToast();

    const {
        filters,
        months,
        years,
        updateFilter,
        clearFilters,
        filterParams
    } = useFilter({ setCurrentPage });

    const {
        expenditures,
        loading,
        error,
        refetch
    } = useExpenditure(filterParams);

    const { peso, date } = useFormat();

    const {
        categories,
        loading: categoriesLoading,
        error: categoriesError,
        saveSubcategory,
        deleteSubcategory,
        refetch: refetchCategories
    } = useBudgetCategories();

    const {
        isTreasurer,
        isSK,
        role,
        isAdmin
    } = useRole();

    const isSKChairman = role === "sk_chairman";
    const canModify = isTreasurer || isSKChairman;
    const canViewSharedReserve = isTreasurer || isAdmin;

    const displayedCategories = isSK
        ? categories.filter(category => category.name === "SK")
        : isTreasurer
            ? categories.filter(category => category.name.toUpperCase() !== "SK")
            : categories;

    const skFilteredExpenditures = isSK
        ? expenditures.filter(e =>
            (e.category_name && e.category_name.toUpperCase() === "SK") ||
            (e.subcategory_name && e.subcategory_name.toUpperCase().includes("SK")) ||
            (e.fund_allocation && e.fund_allocation.toUpperCase() === "SK")
        )
        : isTreasurer
            ? expenditures.filter(e =>
                !(
                    (e.category_name && e.category_name.toUpperCase() === "SK") ||
                    (e.subcategory_name && e.subcategory_name.toUpperCase().includes("SK")) ||
                    (e.fund_allocation && e.fund_allocation.toUpperCase() === "SK")
                )
            )
            : expenditures;

    const {
        totalPages,
        displayedRecords,
        displayedTotal
    } = usePagination({
        currentPage,
        filters,
        records: skFilteredExpenditures
    });

    const activeMonth = filters?.month
        ? Number(filters.month)
        : new Date().getMonth() + 1;

    const activeYear = filters?.year
        ? Number(filters.year)
        : new Date().getFullYear();

    const activePeriod =
        `${activeYear}-${String(activeMonth).padStart(2, "0")}`;

    const selectedMonthName = new Date(
        activeYear,
        activeMonth - 1,
        1
    ).toLocaleDateString("en-PH", {
        month: "long",
        year: "numeric"
    });

    const filteredMonthlyAllocations = monthlyAllocations.filter(
        allocation => getAllocationPeriod(allocation) === activePeriod
    );

    const previousMonthAllocations = monthlyAllocations.filter(
        allocation => {
            const period = getAllocationPeriod(allocation);

            return (
                period.startsWith(`${activeYear}-`) &&
                period < activePeriod
            );
        }
    );

    const previousNetReserve = previousMonthAllocations.reduce(
        (total, allocation) => total + allocationBalance(allocation),
        0
    );

    const currentMonthReserveUsed = filteredMonthlyAllocations.reduce(
        (total, allocation) => total + allocationExcess(allocation),
        0
    );

    const remainingReserve =
        previousNetReserve - currentMonthReserveUsed;

    const agedUnspentAllocations = monthlyAllocations.filter(
        allocation => allocation.unspent_warning === true
    );

    const previousExcessAllocations = previousMonthAllocations.filter(
        allocation => allocationExcess(allocation) > 0
    );

    const historyAllocations = Array.from(
        new Map(
            [
                ...filteredMonthlyAllocations,
                ...agedUnspentAllocations,
                ...previousExcessAllocations
            ].map(allocation => [
                String(allocation.id),
                allocation
            ])
        ).values()
    ).sort((a, b) =>
        String(b.allocation_date).localeCompare(
            String(a.allocation_date)
        )
    );

    const allocationsBySubcategory =
        historyAllocations.reduce((groups, allocation) => {
            const key = String(allocation.subcategory_id);

            if (!groups[key]) {
                groups[key] = [];
            }

            groups[key].push(allocation);

            return groups;
        }, {});

    const currentMonthAllocationsBySubcategory =
        filteredMonthlyAllocations.reduce((groups, allocation) => {
            const key = String(allocation.subcategory_id);

            if (!groups[key]) {
                groups[key] = [];
            }

            groups[key].push(allocation);

            return groups;
        }, {});

    const categoriesWithMonthlyAllocations = displayedCategories
        .map(category => ({
            ...category,
            subcategories: (category.subcategories || [])
                .filter(subcategory => {
                    const hasHistory =
                        (
                            allocationsBySubcategory[
                                String(subcategory.id)
                            ] || []
                        ).length > 0;

                    return subcategory.is_active && hasHistory;
                })
                .map(subcategory => ({
                    ...subcategory,
                    category_name: category.name
                }))
        }))
        .filter(category =>
            category.subcategories.length > 0 ||
            (
                isSK &&
                category.name.toUpperCase() === "SK"
            )
        );

    const loadMonthlyAllocations = useCallback(async () => {
        setAllocationsLoading(true);

        try {
            const response = await axios.get(
                `${API_URL}budget/allocations.php`,
                { withCredentials: true }
            );

            setMonthlyAllocations(response.data.history || []);
            setAllocationError("");
        } catch (requestError) {
            setAllocationError(
                requestError.response?.data?.message ||
                "Failed to load monthly allocations."
            );
        } finally {
            setAllocationsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (isTreasurer || isSK || isAdmin) {
            loadMonthlyAllocations();
        } else {
            setAllocationsLoading(false);
        }
    }, [
        isTreasurer,
        isSK,
        isAdmin,
        loadMonthlyAllocations
    ]);

    const refreshFinancialData = async () => {
        const requests = [
            refetch(),
            loadMonthlyAllocations()
        ];

        if (typeof refetchCategories === "function") {
            requests.push(refetchCategories());
        }

        await Promise.allSettled(requests);
    };

    const handleCloseModal = (open) => {
        setIsModalOpen(open);

        if (!open) {
            setSelectedItem(null);
            refreshFinancialData();
        }
    };

    const openExpenditureModal = (subcategory, allocations) => {
        setSelectedItem({
            ...subcategory,
            allocations
        });

        setIsModalOpen(true);
    };

    const handleArchive = async (id) => {
        try {
            await deleteSubcategory(id);

            showToast(
                "Subcategory archived successfully.",
                "success"
            );

            await loadMonthlyAllocations();
        } catch (e) {
            showToast(
                e.response?.data?.message || e.message,
                "error"
            );
        }
    };

    return (
        <div className="expenditure-page">
            <BackButton />

            <header className="expenditure-header">
                <div>
                    <h1>Expenditures</h1>

                    <p className="expenditure-sub">
                        {loading
                            ? "Loading..."
                            : `${skFilteredExpenditures.length} record${skFilteredExpenditures.length !== 1 ? "s" : ""}`}
                    </p>

                    {canViewSharedReserve && (
                        <div
                            className="previous-funds-summary"
                            aria-live="polite"
                        >
                            {allocationsLoading ? (
                                <span className="muted">
                                    Loading previous unspent funds...
                                </span>
                            ) : allocationError ? (
                                <span className="muted">
                                    Previous unspent funds unavailable
                                </span>
                            ) : (
                                <>
                                    <span>
                                        {remainingReserve < 0
                                            ? "Previous Funds Shortfall:"
                                            : "Previous Unspent Funds:"}
                                    </span>

                                    <strong
                                        className={
                                            remainingReserve < 0
                                                ? "reserve-used"
                                                : "reserve-remaining"
                                        }
                                    >
                                        {peso(Math.abs(remainingReserve) / 100)}
                                    </strong>

                                    <small>
                                        ({selectedMonthName})
                                    </small>

                                    {currentMonthReserveUsed > 0 && (
                                        <div className="previous-funds-deduction">
                                            <span>
                                                {remainingReserve < 0
                                                    ? "Excess requiring previous funds:"
                                                    : "Used to cover overspending:"}
                                            </span>

                                            <strong>
                                                {peso(currentMonthReserveUsed / 100)}
                                            </strong>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    )}
                </div>
            </header>

            {error && (
                <div className="expenditure-error">
                    {error}
                </div>
            )}

            {categoriesError && (
                <div className="expenditure-error">
                    {categoriesError}
                </div>
            )}

            {allocationError && (
                <div className="expenditure-error">
                    {allocationError}
                </div>
            )}

            {!categoriesLoading && categories.length > 0 && (
                <div className="expenditure-category-manager">
                    <div className="expenditure-categories">
                        {categoriesWithMonthlyAllocations.map(category => (
                            <section
                                className="expenditure-category"
                                key={category.id}
                            >
                                <div className="expenditure-category-head">
                                    <div>
                                        <h2>{category.name}</h2>

                                        <div className="fund-number-row">
                                            <span className="fund-label">
                                                Allocated
                                            </span>

                                            <span className="fund-value highlight">
                                                {peso(category.allocated_amount)}
                                            </span>
                                        </div>

                                        <div className="fund-number-row">
                                            <span className="fund-label">
                                                Spent
                                            </span>

                                            <span className="fund-value highlight">
                                                {peso(category.spent_amount)}
                                            </span>
                                        </div>

                                        <div className="fund-number-row">
                                            <span className="fund-label">
                                                Remaining
                                            </span>

                                            <span className="fund-value highlight">
                                                {peso(category.balance)}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                <div className="subcategory-list">
                                    {category.subcategories.map(subcategory => {
                                        const allocations =
                                            allocationsBySubcategory[
                                                String(subcategory.id)
                                            ] || [];

                                        const currentMonthAllocations =
                                            currentMonthAllocationsBySubcategory[
                                                String(subcategory.id)
                                            ] || [];

                                        const hasUnspentAllocation =
                                            allocations.some(
                                                allocation =>
                                                    allocation.unspent_warning === true
                                            );

                                        const hasAvailableAllocation =
                                            currentMonthAllocations.some(
                                                allocation =>
                                                    allocation.is_spendable === true &&
                                                    Number(allocation.remaining_amount) > 0
                                            );

                                        return (
                                            <div
                                                className={`subcategory-row${hasUnspentAllocation ? " unspent-warning" : ""}`}
                                                key={subcategory.id}
                                            >
                                                <div className="subcategory-details">
                                                    <div className="subcategory-title">
                                                        <span>
                                                            {subcategory.name}

                                                            {!subcategory.is_active && (
                                                                <em> (Archived)</em>
                                                            )}

                                                            {hasUnspentAllocation && (
                                                                <small className="subcategory-unspent-warning">
                                                                    Has unspent allocation
                                                                </small>
                                                            )}
                                                        </span>

                                                        {canModify && subcategory.is_active && (
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openExpenditureModal(
                                                                        subcategory,
                                                                        currentMonthAllocations
                                                                    )
                                                                }
                                                                disabled={!hasAvailableAllocation}
                                                            >
                                                                Record Expenditure
                                                            </button>
                                                        )}
                                                    </div>

                                                    <details className="allocation-history">
                                                        <summary>
                                                            View individual monthly allocations ({allocations.length})
                                                        </summary>

                                                        <div className="allocation-history-list">
                                                            {allocations.map(allocation => {
                                                                const excess =
                                                                    allocationExcess(allocation);

                                                                return (
                                                                    <div
                                                                        className={`allocation-history-row${allocation.unspent_warning ? " unspent-warning" : ""}`}
                                                                        key={allocation.id}
                                                                    >
                                                                        <span>
                                                                            {allocation.receipt_source || "Monthly receipt"}

                                                                            {" "}

                                                                            ({allocation.receipt_date || "Date unavailable"})

                                                                            <small>
                                                                                Allocated {allocation.allocation_date}
                                                                            </small>

                                                                            {allocation.is_previous_year && (
                                                                                <small className="previous-year-notice">
                                                                                    Previous Year — Not Spendable
                                                                                </small>
                                                                            )}

                                                                            {allocation.unspent_warning && (
                                                                                <small className="subcategory-unspent-warning">
                                                                                    Unspent for over a month
                                                                                </small>
                                                                            )}
                                                                        </span>

                                                                        <span>
                                                                            {peso(allocation.amount)} allocated
                                                                        </span>

                                                                        <span>
                                                                            {peso(allocation.expenditure_amount)} spent
                                                                        </span>

                                                                        <span>
                                                                            {peso(allocation.remaining_amount)} direct remaining

                                                                            {excess > 0 && (
                                                                                <small className="reserve-allocation-excess">
                                                                                    Used from previous funds: {peso(excess / 100)}
                                                                                </small>
                                                                            )}
                                                                        </span>
                                                                    </div>
                                                                );
                                                            })}
                                                        </div>
                                                    </details>
                                                </div>

                                                {canModify && subcategory.is_active && (
                                                    <div className="subcategory-actions">
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                handleArchive(subcategory.id)
                                                            }
                                                        >
                                                            Archive
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>
                        ))}
                    </div>
                </div>
            )}

            <div className="expenditure-card">
                <div className="expenditure-records-heading">
                    <h2>Expenditure Records</h2>

                    <p>
                        {selectedMonthName}
                    </p>
                </div>

                <Filter
                    filters={filters}
                    updateFilter={updateFilter}
                    months={months}
                    years={years}
                    clearFilters={clearFilters}
                />

                {loading && (
                    <p className="muted">
                        Loading records...
                    </p>
                )}

                {!loading && skFilteredExpenditures.length === 0 && (
                    <div className="expenditure-empty">
                        <p>
                            No expenditure records match the selected month and year.
                        </p>
                    </div>
                )}

                {!loading && skFilteredExpenditures.length > 0 && (
                    <>
                        <div className="expenditure-table-wrap">
                            <table className="expenditure-table">
                                <thead>
                                    <tr>
                                        <th scope="col">Date</th>
                                        <th scope="col">Description</th>
                                        <th scope="col">Fund Allocation</th>
                                        <th scope="col">Supporting Documents</th>
                                        <th scope="col" className="right">Amount</th>
                                        <th scope="col" className="status-column">Status</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {displayedRecords.map(expenditure => {
                                        const status = String(
                                            expenditure.status || "unknown"
                                        ).toLowerCase();

                                        const allocationName =
                                            expenditure.subcategory_name ||
                                            expenditure.category_name ||
                                            expenditure.fund_allocation;

                                        const attachmentCount =
                                            Number(expenditure.attachment_count) || 0;

                                        return (
                                            <tr key={expenditure.id}>
                                                <td className="expenditure-date-cell">
                                                    {date(expenditure.created_at)}
                                                </td>

                                                <td className="expenditure-description-cell">
                                                    {expenditure.description}
                                                </td>

                                                <td>
                                                    {allocationName ? (
                                                        <span className="expenditure-fund-tag">
                                                            {allocationName}
                                                        </span>
                                                    ) : (
                                                        <span className="muted">—</span>
                                                    )}
                                                </td>

                                                <td>
                                                    {attachmentCount > 0 ? (
                                                        <button
                                                            type="button"
                                                            className="expenditure-document-btn"
                                                            onClick={() =>
                                                                setViewFile(expenditure)
                                                            }
                                                        >
                                                            <Paperclip size={14} />

                                                            <span>
                                                                {attachmentCount === 1
                                                                    ? "View document"
                                                                    : `View documents (${attachmentCount})`}
                                                            </span>
                                                        </button>
                                                    ) : (
                                                        <span className="muted">—</span>
                                                    )}
                                                </td>

                                                <td className="right expenditure-amount-cell">
                                                    {peso(expenditure.amount)}
                                                </td>

                                                <td className="status-column">
                                                    {status === "pending" && isAdmin ? (
                                                        <button
                                                            type="button"
                                                            className="expenditure-review-btn"
                                                            onClick={() =>
                                                                setReviewItem(expenditure)
                                                            }
                                                        >
                                                            Review
                                                        </button>
                                                    ) : (
                                                        <span
                                                            className={`expenditure-status expenditure-status-${status}`}
                                                        >
                                                            <span className="expenditure-status-dot" />

                                                            {status.charAt(0).toUpperCase() + status.slice(1)}
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>

                                <tfoot>
                                    <tr className="expenditure-total-row">
                                        <th scope="row" colSpan={4}>
                                            <div className="expenditure-total-label">
                                                <strong>
                                                    Total Expenditures
                                                </strong>

                                                <small>
                                                    {displayedRecords.length} record{displayedRecords.length !== 1 ? "s" : ""} on this page
                                                </small>
                                            </div>
                                        </th>

                                        <td className="right expenditure-total-amount">
                                            {peso(displayedTotal)}
                                        </td>

                                        <td></td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>

                        <Pagination
                            setCurrentPage={setCurrentPage}
                            currentPage={currentPage}
                            totalPages={totalPages}
                        />
                    </>
                )}
            </div>

            {isModalOpen && canModify && (
                <ExpenditureModal
                    setIsModalOpen={handleCloseModal}
                    monthlyAllocations={selectedItem?.allocations || []}
                />
            )}

            {subcategoryForm && canModify && (
                <SubcategoryForm
                    subcategory={subcategoryForm}
                    onClose={() => setSubcategoryForm(null)}
                    onSave={saveSubcategory}
                />
            )}

            {viewFile && (
                <FileListModal
                    expenditure={viewFile}
                    onClose={() => setViewFile(null)}
                />
            )}

            {reviewItem && (
                <ReviewRecord
                    expenditure={reviewItem}
                    onClose={() => setReviewItem(null)}
                    onRefresh={refreshFinancialData}
                />
            )}
        </div>
    );
}

function SubcategoryForm({
    subcategory,
    onClose,
    onSave
}) {
    const [name, setName] = useState(
        subcategory.name || ""
    );

    const [amount, setAmount] = useState(
        String(subcategory.allocated_amount ?? "")
    );

    const [error, setError] = useState("");

    const { showToast } = useToast();

    const isMooe =
        (subcategory.category_name || "").toUpperCase() === "MOOE";

    const submit = async (event) => {
        event.preventDefault();
        setError("");

        try {
            await onSave({
                id: subcategory.id,
                category_id: subcategory.category_id,
                name,
                allocated_amount: Number(amount)
            });

            showToast(
                subcategory.id
                    ? "Budget item updated!"
                    : "Budget item added!",
                "success"
            );

            onClose();
        } catch (requestError) {
            setError(
                requestError.response?.data?.message ||
                requestError.message
            );

            showToast(
                "Failed to save budget item.",
                "error"
            );
        }
    };

    return (
        <div
            className="expenditure-modal-background"
            onClick={onClose}
        >
            <form
                className="expenditure-modal expenditure-form"
                onSubmit={submit}
                onClick={event => event.stopPropagation()}
            >
                <h2>
                    {subcategory.id
                        ? "Edit Budget Item"
                        : "Add Budget Item"}
                </h2>

                {subcategory.category_name && (
                    <p
                        style={{
                            marginTop: "-10px",
                            marginBottom: "16px",
                            fontSize: "0.85rem",
                            color: "var(--card-label)"
                        }}
                    >
                        Adding to:{" "}

                        <strong>
                            {subcategory.category_name}
                        </strong>

                        {" "}category
                    </p>
                )}

                {error && (
                    <div className="expenditure-modal-error">
                        {error}
                    </div>
                )}

                <label>
                    <span>Item Name</span>

                    <input
                        value={name}
                        onChange={event =>
                            setName(event.target.value)
                        }
                        placeholder="e.g., Youth Sports Program"
                        required
                    />
                </label>

                {isMooe ? (
                    <p className="muted">
                        Annual allocation is calculated equally across active MOOE items.
                    </p>
                ) : (
                    <label>
                        <span>Planned Allocation (₱)</span>

                        <CurrencyInput
                            name="allocated_amount"
                            value={amount}
                            onChange={setAmount}
                            min={0}
                            required={false}
                        />
                    </label>
                )}

                <div className="expenditure-modal-actions">
                    <button
                        type="button"
                        className="btn-cancel"
                        onClick={onClose}
                    >
                        Cancel
                    </button>

                    <button
                        type="submit"
                        className="btn-save"
                    >
                        Save Plan
                    </button>
                </div>
            </form>
        </div>
    );
}