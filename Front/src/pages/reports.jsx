import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { jsPDF } from "jspdf";
import BackButton from "../components/back_button";
import sealLogo from "../assets/barangay-malagasang-logo.jpg";
import "../styles/reports.css";
import { useRole } from "../custom_hooks/use_role";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost/Capstone/Back/endpoints/";

const months = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December"
];

const isSKItem = (value) => {
    const name = String(value || "").toUpperCase();

    return (
        name.includes("SK") ||
        name.includes("SANGGUNIANG KABATAAN")
    );
};

export default function Reports() {
    const [month, setMonth] = useState(new Date().getMonth() + 1);
    const [year, setYear] = useState(new Date().getFullYear());
    const [requestedReportType, setReportType] = useState("financial");
    const [selectedCategoryId, setSelectedCategoryId] = useState(null);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [downloadFeedback, setDownloadFeedback] = useState("");
    const [isDownloading, setIsDownloading] = useState(false);

    const reportRef = useRef(null);

    const { isSkChair, isSK, isTreasurer } = useRole();

    const isSkRole = isSkChair || isSK;

    const reportType = isTreasurer
        ? requestedReportType
        : "category";

    const formatPeso = (value) => {
        const formatted = Number(value || 0).toLocaleString("en-PH", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });

        return (
            <span style={{ whiteSpace: "nowrap" }}>
                {isDownloading ? "PHP " : "₱"}
                {formatted}
            </span>
        );
    };

    const years = Array.from(
        { length: 6 },
        (_, index) => new Date().getFullYear() - index
    );

    const fetchReport = useCallback(async (signal) => {
        setLoading(true);
        setError("");
        setData(null);

        try {
            const response = await axios.get(
                `${API_URL}reports/financial_report.php`,
                {
                    params: {
                        month,
                        year,
                        report: reportType
                    },
                    withCredentials: true,
                    signal
                }
            );

            if (signal.aborted) return;

            if (!response.data.success) {
                throw new Error(
                    response.data.message || "Unable to load report."
                );
            }

            setData(response.data);

            if (reportType === "category") {
                const reports = (
                    response.data.categoryReports || []
                ).filter(category =>
                    isSkRole
                        ? isSKItem(category.category_name)
                        : true
                );

                setSelectedCategoryId(previousId => {
                    const existingCategory = reports.find(
                        category =>
                            String(category.category_id) ===
                            String(previousId)
                    );

                    if (existingCategory) {
                        return String(existingCategory.category_id);
                    }

                    return reports.length
                        ? String(reports[0].category_id)
                        : null;
                });
            }

        } catch (requestError) {
            if (signal.aborted) return;

            setError(
                requestError.response?.data?.message ||
                requestError.message ||
                "Unable to load report."
            );

        } finally {
            if (!signal.aborted) {
                setLoading(false);
            }
        }
    }, [month, year, reportType, isSkRole]);

    useEffect(() => {
        const controller = new AbortController();

        const timer = setTimeout(() => {
            fetchReport(controller.signal);
        }, 0);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [fetchReport]);

    const downloadReport = async () => {
        setDownloadFeedback("");
        setIsDownloading(true);

        try {
            await new Promise(resolve => setTimeout(resolve, 50));

            if (!reportRef.current) {
                throw new Error("Report is not available for download.");
            }

            await document.fonts.ready;

            const pdf = new jsPDF({
                orientation: "portrait",
                unit: "pt",
                format: "a4"
            });

            const margin = 24;
            const pageWidth = pdf.internal.pageSize.getWidth();
            const printableWidth = pageWidth - margin * 2;
            const windowWidth = 800;

            await pdf.html(reportRef.current, {
                margin: [margin, margin, margin, margin],
                autoPaging: "text",
                width: printableWidth,
                windowWidth,
                html2canvas: {
                    scale: printableWidth / windowWidth,
                    useCORS: true,
                    letterRendering: true,
                    scrollY: 0,
                    scrollX: 0,
                    backgroundColor: "#ffffff",
                    windowWidth
                }
            });

            pdf.save(
                `financial-report-${months[month - 1].toLowerCase()}-${year}.pdf`
            );

            setDownloadFeedback("Report downloaded.");

        } catch (err) {
            console.error("PDF generation error:", err);

            setDownloadFeedback(
                "Unable to download report. Please try again."
            );

        } finally {
            setIsDownloading(false);
        }
    };

    const rows = (items, empty, render, colSpan = 5) =>
        items.length
            ? items.map(render)
            : (
                <tr>
                    <td colSpan={colSpan} className="center empty-row">
                        {empty}
                    </td>
                </tr>
            );

    const allowedCategoryReports = (
        data?.categoryReports || []
    ).filter(category =>
        isSkRole
            ? isSKItem(category.category_name)
            : true
    );

    const selectedCategory = allowedCategoryReports.find(
        category =>
            String(category.category_id) ===
            String(selectedCategoryId)
    );

    const filteredAnnualRevenues =
        data?.annualRevenues?.filter(row =>
            isSkRole ? isSKItem(row.source) : true
        ) || [];

    const filteredMonthlyReceipts =
        data?.monthlyReceipts?.filter(row =>
            isSkRole ? isSKItem(row.source) : true
        ) || [];

    const filteredMonthlyAllocations =
        data?.monthlyAllocations?.filter(row =>
            isSkRole ? isSKItem(row.category_name) : true
        ) || [];

    const filteredExpenditureBreakdown =
        data?.expenditureBreakdown?.filter(row =>
            isSkRole ? isSKItem(row.category_name) : true
        ) || [];

    const filteredAllocationUtilization =
        data?.allocationUtilization?.filter(row =>
            isSkRole ? isSKItem(row.category_name) : true
        ) || [];

    const calcTotalAnnual = filteredAnnualRevenues.reduce(
        (sum, row) => sum + Number(row.total_amount || 0),
        0
    );

    const calcTotalReceipts = filteredMonthlyReceipts.reduce(
        (sum, row) => sum + Number(row.amount || 0),
        0
    );

    const calcTotalAllocated = filteredMonthlyAllocations.reduce(
        (sum, row) => sum + Number(row.amount || 0),
        0
    );

    const calcTotalExpenditure = filteredExpenditureBreakdown.reduce(
        (sum, row) => sum + Number(row.total_amount || 0),
        0
    );

    const reportUnavailable =
        loading ||
        !data ||
        Boolean(error) ||
        (reportType === "category" && !selectedCategory);

    return (
        <div className="reports-page">
            <BackButton />

            <header className="reports-header">
                <div>
                    <h1>Financial Reports</h1>
                    <p>Monthly cash activity and annual budget reference</p>
                </div>

                <div className="report-actions">
                    <select
                        aria-label="Report type"
                        value={reportType}
                        disabled={isDownloading}
                        onChange={event => {
                            setReportType(event.target.value);
                            setData(null);
                            setDownloadFeedback("");
                        }}
                    >
                        {isTreasurer && (
                            <option value="financial">
                                Monthly Financial Report
                            </option>
                        )}

                        <option value="category">
                            {isSkRole
                                ? "SK Monthly Report"
                                : "Categorical Expenditure Report"}
                        </option>
                    </select>

                    <select
                        aria-label="Report month"
                        value={month}
                        disabled={isDownloading}
                        onChange={event => {
                            setMonth(Number(event.target.value));
                            setData(null);
                            setDownloadFeedback("");
                        }}
                    >
                        {months.map((name, index) => (
                            <option key={name} value={index + 1}>
                                {name}
                            </option>
                        ))}
                    </select>

                    <select
                        aria-label="Report year"
                        value={year}
                        disabled={isDownloading}
                        onChange={event => {
                            setYear(Number(event.target.value));
                            setData(null);
                            setDownloadFeedback("");
                        }}
                    >
                        {years.map(value => (
                            <option key={value} value={value}>
                                {value}
                            </option>
                        ))}
                    </select>

                    {reportType === "category" && (
                        <select
                            className="category-report-dropdown"
                            aria-label="Expenditure category"
                            title="Select expenditure category"
                            value={
                                selectedCategory
                                    ? String(selectedCategory.category_id)
                                    : ""
                            }
                            disabled={
                                loading ||
                                !allowedCategoryReports.length ||
                                isDownloading
                            }
                            onChange={event => {
                                setSelectedCategoryId(event.target.value);
                                setDownloadFeedback("");
                            }}
                        >
                            <option value="" disabled>
                                {loading
                                    ? "Loading categories..."
                                    : allowedCategoryReports.length === 0
                                        ? "No categories"
                                        : "Select category"}
                            </option>

                            {allowedCategoryReports.map(category => (
                                <option
                                    key={category.category_id}
                                    value={String(category.category_id)}
                                >
                                    {category.category_name}
                                </option>
                            ))}
                        </select>
                    )}

                    <button
                        className="btn-print"
                        type="button"
                        onClick={() => window.print()}
                        disabled={reportUnavailable || isDownloading}
                    >
                        Print Report
                    </button>

                    <button
                        className="btn-download"
                        type="button"
                        onClick={downloadReport}
                        disabled={reportUnavailable || isDownloading}
                    >
                        {isDownloading
                            ? "Downloading..."
                            : "Download Report"}
                    </button>
                </div>
            </header>

            {loading && <p>Loading report...</p>}

            {error && (
                <p className="report-error">{error}</p>
            )}

            {downloadFeedback && (
                <p className="report-feedback">
                    {downloadFeedback}
                </p>
            )}

            {!loading &&
                data &&
                reportType === "category" &&
                allowedCategoryReports.length === 0 && (
                    <p className="report-empty">
                        No budget categories available.
                    </p>
                )}

            {!loading &&
                data &&
                reportType === "category" &&
                selectedCategory && (
                    <div className="report-document" ref={reportRef}>
                        <div className="print-header">
                            <div className="print-header-left">
                                <p>Republic of the Philippines</p>
                                <p>Province of Cavite</p>
                                <p>City of Imus</p>

                                <h2>BARANGAY MALAGASANG II-A</h2>

                                <p>
                                    {isSkRole
                                        ? "Office of the Sangguniang Kabataan"
                                        : "Office of the Barangay Treasurer"}
                                </p>
                            </div>

                            <img
                                src={sealLogo}
                                alt="Barangay Seal"
                                className="print-logo"
                            />

                            <div className="print-header-right">
                                <p>
                                    {isSkRole
                                        ? "SK Monthly Report"
                                        : "Category-wise Expenditure Report"}
                                </p>

                                <p>
                                    For {months[month - 1]} {year}
                                </p>
                            </div>
                        </div>

                        <div className="print-divider" />

                        <h4>{selectedCategory.category_name}</h4>

                        <table className="report-table">
                            <thead>
                                <tr>
                                    <th>Expenditure Date</th>
                                    <th>Budget Item / Subcategory</th>
                                    <th>Description / Particulars</th>
                                    <th className="right">Amount</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows(
                                    selectedCategory.expenditures || [],
                                    "No expenditures recorded for this period.",
                                    row => (
                                        <tr key={row.id}>
                                            <td>{row.expenditure_date}</td>
                                            <td>{row.subcategory_name}</td>
                                            <td>{row.description}</td>

                                            <td className="right">
                                                {formatPeso(row.amount)}
                                            </td>
                                        </tr>
                                    ),
                                    4
                                )}

                                <tr className="total-row">
                                    <td colSpan="3">
                                        TOTAL EXPENDITURES
                                    </td>

                                    <td className="right">
                                        {formatPeso(
                                            selectedCategory.total_expenditure
                                        )}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        <div className="print-footer">
                            <div className="signature-block">
                                <p>Prepared by:</p>
                                <div className="signature-line" />

                                <p className="signature-name">
                                    {isSkRole
                                        ? "SK Chairperson"
                                        : "Barangay Treasurer"}
                                </p>
                            </div>

                            <div className="signature-block">
                                <p>Approved by:</p>
                                <div className="signature-line" />

                                <p className="signature-name">
                                    Barangay Captain
                                </p>
                            </div>
                        </div>
                    </div>
                )}

            {!loading &&
                data &&
                reportType === "financial" && (
                    <div className="report-document" ref={reportRef}>
                        <div className="print-header">
                            <div className="print-header-left">
                                <p>Republic of the Philippines</p>
                                <p>Province of Cavite</p>
                                <p>City of Imus</p>

                                <h2>BARANGAY MALAGASANG II-A</h2>

                                <p>
                                    {isSkRole
                                        ? "Office of the Sangguniang Kabataan"
                                        : "Office of the Barangay Treasurer"}
                                </p>
                            </div>

                            <img
                                src={sealLogo}
                                alt="Barangay Seal"
                                className="print-logo"
                            />

                            <div className="print-header-right">
                                <p>
                                    {isSkRole
                                        ? "SK Financial Report"
                                        : "Monthly Financial Report"}
                                </p>

                                <p>
                                    For {months[month - 1]} {year}
                                </p>
                            </div>
                        </div>

                        <div className="print-divider" />

                        <h4>PART I: ANNUAL BUDGET REFERENCE</h4>

                        <table className="report-table">
                            <thead>
                                <tr>
                                    <th>Source</th>
                                    <th className="center">Records</th>
                                    <th className="right">Amount</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows(
                                    filteredAnnualRevenues,
                                    "No annual budget records.",
                                    row => (
                                        <tr key={row.source}>
                                            <td>{row.source}</td>

                                            <td className="center">
                                                {row.entry_count}
                                            </td>

                                            <td className="right">
                                                {formatPeso(row.total_amount)}
                                            </td>
                                        </tr>
                                    ),
                                    3
                                )}

                                <tr className="total-row">
                                    <td colSpan="2">
                                        TOTAL ANNUAL APPROVED BUDGET
                                    </td>

                                    <td className="right">
                                        {formatPeso(
                                            isSkRole
                                                ? calcTotalAnnual
                                                : data.annualIncome.total_annual_income
                                        )}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        <h4>PART II: MONTHLY BUDGET RELEASE</h4>

                        <table className="report-table">
                            <thead>
                                <tr>
                                    <th>Receipt Date</th>
                                    <th>Source</th>
                                    <th className="right">Amount</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows(
                                    filteredMonthlyReceipts,
                                    "No monthly receipts recorded.",
                                    row => (
                                        <tr key={row.id}>
                                            <td>{row.receipt_date}</td>
                                            <td>{row.source}</td>

                                            <td className="right">
                                                {formatPeso(row.amount)}
                                            </td>
                                        </tr>
                                    ),
                                    3
                                )}

                                <tr className="total-row">
                                    <td colSpan="2">
                                        TOTAL RECEIPTS ({filteredMonthlyReceipts.length})
                                    </td>

                                    <td className="right">
                                        {formatPeso(
                                            isSkRole
                                                ? calcTotalReceipts
                                                : data.totalMonthlyReceipts
                                        )}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        <h4>PART III: MONTHLY ALLOCATION ACTIVITY</h4>

                        <table className="report-table">
                            <thead>
                                <tr>
                                    <th>Receipt / Dates</th>
                                    <th>Category / Budget Item</th>
                                    <th className="right">Allocated</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows(
                                    filteredMonthlyAllocations,
                                    "No allocations recorded.",
                                    row => (
                                        <tr key={row.id}>
                                            <td>
                                                {row.receipt_source} ({row.receipt_date})
                                                <br />
                                                Allocated: {row.allocation_date}
                                            </td>

                                            <td>
                                                {row.category_name} / {row.subcategory_name}
                                            </td>

                                            <td className="right">
                                                {formatPeso(row.amount)}
                                            </td>
                                        </tr>
                                    ),
                                    3
                                )}

                                <tr className="total-row">
                                    <td colSpan="2">
                                        TOTAL ALLOCATED THIS MONTH
                                    </td>

                                    <td className="right">
                                        {formatPeso(
                                            isSkRole
                                                ? calcTotalAllocated
                                                : data.totalMonthlyAllocated
                                        )}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        <h4>PART IV: MONTHLY EXPENDITURES</h4>

                        <table className="report-table">
                            <thead>
                                <tr>
                                    <th>Category / Budget Item</th>
                                    <th className="center">Entries</th>
                                    <th className="right">Amount</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows(
                                    filteredExpenditureBreakdown,
                                    "No expenditures recorded.",
                                    (row, index) => (
                                        <tr
                                            key={`${row.category_name}-${row.subcategory_name}-${index}`}
                                        >
                                            <td>
                                                {row.category_name} / {row.subcategory_name}
                                            </td>

                                            <td className="center">
                                                {row.entry_count}
                                            </td>

                                            <td className="right">
                                                {formatPeso(row.total_amount)}
                                            </td>
                                        </tr>
                                    ),
                                    3
                                )}

                                <tr className="total-row">
                                    <td colSpan="2">
                                        TOTAL EXPENDITURES
                                    </td>

                                    <td className="right">
                                        {formatPeso(
                                            isSkRole
                                                ? calcTotalExpenditure
                                                : data.totalExpenditure
                                        )}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        <h4>PART V: ALLOCATION UTILIZATION</h4>

                        <table className="report-table allocation-table">
                            <thead>
                                <tr>
                                    <th>Receipt / Allocation Date</th>
                                    <th>Category / Budget Item</th>
                                    <th className="right">Allocated</th>
                                    <th className="right">Excess Avail.</th>
                                    <th className="right">Spent</th>
                                    <th className="right">Covered by Excess</th>
                                    <th className="right">Remaining</th>
                                </tr>
                            </thead>

                            <tbody>
                                {rows(
                                    filteredAllocationUtilization,
                                    "No allocation history for this year.",
                                    row => (
                                        <tr key={row.id}>
                                            <td>
                                                {row.receipt_source} ({row.receipt_date})
                                                <br />
                                                {row.allocation_date}
                                            </td>

                                            <td>
                                                {row.category_name} / {row.subcategory_name}
                                            </td>

                                            <td className="right">
                                                {formatPeso(row.amount)}
                                            </td>

                                            <td className="right">
                                                {formatPeso(row.excess_available)}
                                            </td>

                                            <td className="right">
                                                {formatPeso(row.expenditure_amount)}
                                            </td>

                                            <td className="right">
                                                {row.covered_by_excess > 0
                                                    ? formatPeso(row.covered_by_excess)
                                                    : formatPeso(0)}
                                            </td>

                                            <td className="right">
                                                {formatPeso(row.remaining_amount)}

                                                {row.is_deficit && (
                                                    <span
                                                        style={{
                                                            display: "block",
                                                            fontSize: "0.7rem",
                                                            color: "#dc2626",
                                                            marginTop: "4px"
                                                        }}
                                                    >
                                                        (True Deficit)
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    ),
                                    7
                                )}
                            </tbody>
                        </table>

                        <div className="print-footer">
                            <div className="signature-block">
                                <p>Prepared by:</p>
                                <div className="signature-line" />

                                <p className="signature-name">
                                    {isSkRole
                                        ? "SK Chairperson"
                                        : "Barangay Treasurer"}
                                </p>
                            </div>

                            <div className="signature-block">
                                <p>Approved by:</p>
                                <div className="signature-line" />

                                <p className="signature-name">
                                    Barangay Captain
                                </p>
                            </div>
                        </div>
                    </div>
                )}
        </div>
    );
}