import { useCallback, useEffect, useRef, useState } from "react";
import axios from "axios";
import { jsPDF } from "jspdf";
import BackButton from "../components/back_button";
import sealLogo from "../assets/barangay-malagasang-logo.jpg";
import "../styles/reports.css";
import { useRole } from '../custom_hooks/use_role';

const API_URL = import.meta.env.VITE_API_URL || "http://localhost/Capstone/Back/endpoints/";
const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function Reports() {
    const [month, setMonth] = useState(new Date().getMonth() + 1);
    const [year, setYear] = useState(new Date().getFullYear());
    const [reportType, setReportType] = useState("financial");
    const [selectedCategoryId, setSelectedCategoryId] = useState(null);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [downloadFeedback, setDownloadFeedback] = useState("");
    const [isDownloading, setIsDownloading] = useState(false);
    const reportRef = useRef(null);

    const formatPeso = (value) => {
        const formatted = Number(value || 0).toLocaleString("en-PH", { minimumFractionDigits: 2 });
        if (isDownloading) {
            return <span style={{ whiteSpace: 'nowrap' }}>PHP {formatted}</span>;
        }
        return <span style={{ whiteSpace: 'nowrap' }}>&#8369;{formatted}</span>;
    };

    const years = Array.from({ length: 6 }, (_, index) => new Date().getFullYear() - index);
    const { isSkChair, isSK, isTreasurer } = useRole();
    const isSkRole = isSkChair || isSK;

    const fetchReport = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const response = await axios.get(`${API_URL}reports/financial_report.php?month=${month}&year=${year}&report=${reportType}`, { withCredentials: true });
            if (!response.data.success) throw new Error(response.data.message || "Unable to load report.");
            setData(response.data);
            if (reportType === "category") {
                const reports = response.data.categoryReports || [];
                
                let defaultId = null;
                if (isSkRole) {
                    const skCat = reports.find(c => {
                        const name = (c.category_name || '').toUpperCase();
                        return name.includes('SK') || name.includes('SANGGUNIANG KABATAAN');
                    });
                    defaultId = skCat?.category_id ?? null;
                } else {
                    defaultId = reports[0]?.category_id ?? null;
                }
                
                setSelectedCategoryId(defaultId);
            }
        } catch (requestError) {
            setError(requestError.response?.data?.message || requestError.message || "Unable to load report.");
        } finally {
            setLoading(false);
        }
    }, [month, year, reportType, isSkRole]);

    useEffect(() => {
        const timer = setTimeout(fetchReport, 0);
        return () => clearTimeout(timer);
    }, [fetchReport]);

    const downloadReport = async () => {
        setDownloadFeedback("");
        setIsDownloading(true);
        
        try {
            await new Promise(resolve => setTimeout(resolve, 50)); 
            
            if (!reportRef.current) throw new Error("Report is not available for download.");
            await document.fonts.ready;
            
            const pdf = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
            const margin = 24;
            const pageWidth = pdf.internal.pageSize.getWidth();
            const printableWidth = pageWidth - (margin * 2); 
            const windowWidth = 800;
            
            await pdf.html(reportRef.current, {
                margin: [margin, margin, margin, margin],
                autoPaging: "text",
                width: printableWidth,
                windowWidth: windowWidth,
                html2canvas: { 
                    scale: printableWidth / windowWidth,
                    useCORS: true, 
                    letterRendering: true, 
                    scrollY: 0, 
                    scrollX: 0,
                    backgroundColor: "#ffffff",
                    windowWidth: windowWidth
                }
            });
            
            pdf.save(`financial-report-${months[month - 1].toLowerCase()}-${year}.pdf`);
            setDownloadFeedback("Report downloaded.");
        } catch (err) {
            console.error("PDF generation error:", err);
            setDownloadFeedback("Unable to download report. Please try again.");
        } finally {
            setIsDownloading(false);
        }
    };

    const rows = (items, empty, render, colSpan = 5) => items.length ? items.map(render) : <tr><td colSpan={colSpan} className="center empty-row">{empty}</td></tr>;
    const selectedCategory = data?.categoryReports?.find((category) => category.category_id === selectedCategoryId);

    const allowedCategoryReports = data?.categoryReports?.filter(category => {
        if (isSkRole) {
            const catName = (category.category_name || '').toUpperCase();
            return catName.includes('SK') || catName.includes('SANGGUNIANG KABATAAN');
        }
        return true;
    }) || [];

    const isSKItem = (str) => {
        if (!str) return false;
        const upper = str.toUpperCase();
        return upper.includes('SK') || upper.includes('SANGGUNIANG KABATAAN');
    };

    const filteredAnnualRevenues = data?.annualRevenues?.filter(row => isSkRole ? isSKItem(row.source) : true) || [];
    const filteredMonthlyReceipts = data?.monthlyReceipts?.filter(row => isSkRole ? isSKItem(row.source) : true) || [];
    const filteredMonthlyAllocations = data?.monthlyAllocations?.filter(row => isSkRole ? isSKItem(row.category_name) : true) || [];
    const filteredExpenditureBreakdown = data?.expenditureBreakdown?.filter(row => isSkRole ? isSKItem(row.category_name) : true) || [];
    const filteredAllocationUtilization = data?.allocationUtilization?.filter(row => isSkRole ? isSKItem(row.category_name) : true) || [];

    const calcTotalAnnual = filteredAnnualRevenues.reduce((sum, r) => sum + Number(r.total_amount || 0), 0);
    const calcTotalReceipts = filteredMonthlyReceipts.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const calcTotalAllocated = filteredMonthlyAllocations.reduce((sum, r) => sum + Number(r.amount || 0), 0);
    const calcTotalExpenditure = filteredExpenditureBreakdown.reduce((sum, r) => sum + Number(r.total_amount || 0), 0);

    return (
        <div className="reports-page">
            <BackButton />
            <header className="reports-header">
                <div>
                    <h1>Financial Reports</h1>
                    <p>Monthly cash activity and annual budget reference</p>
                </div>
                <div className="report-actions">
                    <select value={reportType} onChange={(event) => { setReportType(event.target.value); setData(null); }}>
                        {isTreasurer && (
                            <option value="financial">Monthly Financial Report</option>
                        )}
                        <option value="category">
                            {isSK ? "SK Monthly Report" : "Categorical Expenditure Report"}
                        </option>
                    </select>
                    <select value={month} onChange={(event) => setMonth(Number(event.target.value))}>{months.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}</select>
                    <select value={year} onChange={(event) => setYear(Number(event.target.value))}>{years.map((value) => <option key={value} value={value}>{value}</option>)}</select>
                    <button className="btn-print" type="button" onClick={() => window.print()}>Print Report</button>
                    <button className="btn-download" type="button" onClick={downloadReport} disabled={!data || (reportType === "category" && !selectedCategory) || isDownloading}>
                        {isDownloading ? "Downloading..." : "Download Report"}
                    </button>
                </div>
            </header>
            
            {loading && <p>Loading report...</p>}
            {error && <p className="report-error">{error}</p>}
            {downloadFeedback && <p className="report-feedback">{downloadFeedback}</p>}
            
            {!loading && data && reportType === "category" && (
                <div className="category-report-selector">
                    <strong>Categories with expenditures:</strong>
                    {allowedCategoryReports.length ? allowedCategoryReports.map((category) => (
                        <button
                            key={category.category_id}
                            type="button"
                            className={category.category_id === selectedCategoryId ? "selected" : ""}
                            onClick={() => setSelectedCategoryId(category.category_id)}
                        >
                            {category.category_name}
                        </button>
                    )) : <span>No expenditures recorded for this period.</span>}
                </div>
            )}

            {!loading && data && reportType === "category" && selectedCategory && (
                <div className="report-document" ref={reportRef}>
                    <div className="print-header">
                        <div className="print-header-left">
                            <p>Republic of the Philippines</p>
                            <p>Province of Cavite</p>
                            <p>City of Imus</p>
                            <h2>BARANGAY MALAGASANG II-A</h2>
                            <p>{isSkRole ? "Office of the Sangguniang Kabataan" : "Office of the Barangay Treasurer"}</p>
                        </div>
                        <img src={sealLogo} alt="Barangay Seal" className="print-logo" />
                        <div className="print-header-right">
                            <p>{isSK ? "SK Monthly Report" : "Category-wise Expenditure Report"}</p>
                            <p>For {months[month - 1]} {year}</p>
                        </div>
                    </div>
                    <div className="print-divider" />
                    <h4>{selectedCategory.category_name}</h4>
                    <table className="report-table"><thead><tr><th>Expenditure Date</th><th>Budget Item / Subcategory</th><th>Description / Particulars</th><th className="right">Amount</th></tr></thead><tbody>
                        {selectedCategory.expenditures.map((row) => <tr key={row.id}><td>{row.expenditure_date}</td><td>{row.subcategory_name}</td><td>{row.description}</td><td className="right">{formatPeso(row.amount)}</td></tr>)}
                        <tr className="total-row"><td colSpan="3">TOTAL EXPENDITURES</td><td className="right">{formatPeso(selectedCategory.total_expenditure)}</td></tr>
                    </tbody></table>
                    <div className="print-footer">
                        <div className="signature-block">
                            <p>Prepared by:</p>
                            <div className="signature-line" />
                            <p className="signature-name">{isSkRole ? "SK Chairperson" : "Barangay Treasurer"}</p>
                        </div>
                        <div className="signature-block">
                            <p>Approved by:</p>
                            <div className="signature-line" />
                            <p className="signature-name">Barangay Captain</p>
                        </div>
                    </div>
                </div>
            )}
            
            {!loading && data && reportType === "financial" && (
                <div className="report-document" ref={reportRef}>
                    <div className="print-header">
                        <div className="print-header-left">
                            <p>Republic of the Philippines</p>
                            <p>Province of Cavite</p>
                            <p>City of Imus</p>
                            <h2>BARANGAY MALAGASANG II-A</h2>
                            <p>{isSkRole ? "Office of the Sangguniang Kabataan" : "Office of the Barangay Treasurer"}</p>
                        </div>
                        <img src={sealLogo} alt="Barangay Seal" className="print-logo" />
                        <div className="print-header-right">
                            <p>{isSkRole ? "SK Financial Report" : "Monthly Financial Report"}</p>
                            <p>For {months[month - 1]} {year}</p>
                        </div>
                    </div>
                    <div className="print-divider" />

                    <h4>PART I: ANNUAL BUDGET REFERENCE</h4>
                    <table className="report-table"><thead><tr><th>Source</th><th className="center">Records</th><th className="right">Amount</th></tr></thead><tbody>
                        {rows(filteredAnnualRevenues, "No annual budget records.", (row) => <tr key={row.source}><td>{row.source}</td><td className="center">{row.entry_count}</td><td className="right">{formatPeso(row.total_amount)}</td></tr>, 3)}
                        <tr className="total-row"><td colSpan="2">TOTAL ANNUAL APPROVED BUDGET</td><td className="right">{formatPeso(isSkRole ? calcTotalAnnual : data.annualIncome.total_annual_income)}</td></tr>
                    </tbody></table>

                    <h4>PART II: MONTHLY BUDGET RELEASE</h4>
                    <table className="report-table"><thead><tr><th>Receipt Date</th><th>Source</th><th className="right">Amount</th></tr></thead><tbody>
                        {rows(filteredMonthlyReceipts, "No monthly receipts recorded.", (row) => <tr key={row.id}><td>{row.receipt_date}</td><td>{row.source}</td><td className="right">{formatPeso(row.amount)}</td></tr>, 3)}
                        <tr className="total-row"><td colSpan="2">TOTAL RECEIPTS ({filteredMonthlyReceipts.length})</td><td className="right">{formatPeso(isSkRole ? calcTotalReceipts : data.totalMonthlyReceipts)}</td></tr>
                    </tbody></table>

                    <h4>PART III: MONTHLY ALLOCATION ACTIVITY</h4>
                    <table className="report-table"><thead><tr><th>Receipt / Dates</th><th>Category / Budget Item</th><th className="right">Allocated</th></tr></thead><tbody>
                        {rows(filteredMonthlyAllocations, "No allocations recorded.", (row) => <tr key={row.id}><td>{row.receipt_source} ({row.receipt_date})<br />Allocated: {row.allocation_date}</td><td>{row.category_name} / {row.subcategory_name}</td><td className="right">{formatPeso(row.amount)}</td></tr>, 3)}
                        <tr className="total-row"><td colSpan="2">TOTAL ALLOCATED THIS MONTH</td><td className="right">{formatPeso(isSkRole ? calcTotalAllocated : data.totalMonthlyAllocated)}</td></tr>
                    </tbody></table>

                    <h4>PART IV: MONTHLY EXPENDITURES</h4>
                    <table className="report-table"><thead><tr><th>Category / Budget Item</th><th className="center">Entries</th><th className="right">Amount</th></tr></thead><tbody>
                        {rows(filteredExpenditureBreakdown, "No expenditures recorded.", (row, index) => <tr key={`${row.category_name}-${row.subcategory_name}-${index}`}><td>{row.category_name} / {row.subcategory_name}</td><td className="center">{row.entry_count}</td><td className="right">{formatPeso(row.total_amount)}</td></tr>, 3)}
                        <tr className="total-row"><td colSpan="2">TOTAL EXPENDITURES</td><td className="right">{formatPeso(isSkRole ? calcTotalExpenditure : data.totalExpenditure)}</td></tr>
                    </tbody></table>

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
                            {rows(filteredAllocationUtilization, "No allocation history for this year.", (row) => (
                                <tr key={row.id}>
                                    <td>{row.receipt_source} ({row.receipt_date})<br />{row.allocation_date}</td>
                                    <td>{row.category_name} / {row.subcategory_name}</td>
                                    <td className="right">{formatPeso(row.amount)}</td>
                                    <td className="right">{formatPeso(row.excess_available)}</td>
                                    <td className="right">{formatPeso(row.expenditure_amount)}</td>
                                    <td className="right">
                                        {row.covered_by_excess > 0 ? formatPeso(row.covered_by_excess) : formatPeso(0)}
                                    </td>
                                    <td className="right">
                                        {formatPeso(row.remaining_amount)}
                                        {row.is_deficit && (
                                            <span style={{ display: 'block', fontSize: '0.7rem', color: '#dc2626', marginTop: '4px' }}>
                                                (True Deficit)
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            ), 7)}
                        </tbody>
                    </table>

                    <div className="print-footer">
                        <div className="signature-block">
                            <p>Prepared by:</p>
                            <div className="signature-line" />
                            <p className="signature-name">{isSkRole ? "SK Chairperson" : "Barangay Treasurer"}</p>
                        </div>
                        <div className="signature-block">
                            <p>Approved by:</p>
                            <div className="signature-line" />
                            <p className="signature-name">Barangay Captain</p>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}