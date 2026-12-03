import { useState } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import { UploadCloud, FileText, X, ScanLine } from "lucide-react";
import { useToast } from "../context/toast_context";
import { useRole } from "../custom_hooks/use_role";
import useVerifyReceipt from "../custom_hooks/use_verify_receipt";
import CurrencyInput from "./currency_input";
import "../styles/revenue.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost/Capstone/Back/endpoints/";

const documentTypes = [
    { value: "official_receipt", label: "Official Receipt" },
    { value: "bank_deposit_slip", label: "Bank Deposit Slip" },
    { value: "electronic_payment_receipt", label: "Electronic Payment Receipt" },
    { value: "fund_release_document", label: "Fund Release Document" },
    { value: "other", label: "Others" }
];

const getManilaDate = () => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const getPart = (type) =>
        parts.find(part => part.type === type).value;

    return `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
};

const peso = (value) =>
    `₱${Number(value).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;

export default function Revenue_Modal({
    setIsModalOpen,
    unreleasedAnnualBudget = null
}) {
    const [loading, setLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");

    const today = getManilaDate();

    const [receiptFile, setReceiptFile] = useState(null);
    const [supportingFiles, setSupportingFiles] = useState([]);
    const [documentType, setDocumentType] = useState("");

    const [amount, setAmount] = useState("");
    const [particular, setParticular] = useState("NTA");
    const [customSource, setCustomSource] = useState("");

    const [isScanning, setIsScanning] = useState(false);
    const [ocrStatus, setOcrStatus] = useState("idle");

    const [isDraggingReceipt, setIsDraggingReceipt] = useState(false);
    const [isDraggingDocs, setIsDraggingDocs] = useState(false);

    const { showToast } = useToast();
    const { isTreasurer } = useRole();

    const [recordType, setRecordType] = useState(
        isTreasurer ? "annual_budget" : "monthly_receipt"
    );

    const {
        handleReceiptChange,
        detectedAmount,
        detectedLabel,
        scanReason
    } = useVerifyReceipt({
        setOcrStatus,
        setIsScanning,
        setReceiptFile,
        setAmount,
        amount,
        receiptFile,
        documentType
    });

    const monthlyReceiptExceedsBudget =
        recordType === "monthly_receipt" &&
        unreleasedAnnualBudget !== null &&
        Number(amount) > Number(unreleasedAnnualBudget) + 0.005;

    const handleRecordTypeChange = (event) => {
        setRecordType(event.target.value);
    };

    const handleDocumentTypeChange = (event) => {
        const nextType = event.target.value;

        setDocumentType(nextType);
        setErrorMessage("");

        if (receiptFile) {
            handleReceiptChange(receiptFile, nextType);
        }
    };

    const handleReceiptUpload = (file) => {
        if (!documentType) {
            setErrorMessage(
                "Please select a document type before uploading a receipt."
            );
            return;
        }

        setErrorMessage("");
        handleReceiptChange(file, documentType);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        setLoading(true);
        setErrorMessage("");

        const formData = new FormData(event.target);

        formData.set("record_type", recordType);
        formData.set("amount", amount);
        formData.delete("attachments[]");

        if (receiptFile) {
            formData.append("attachments[]", receiptFile);
        }

        supportingFiles.forEach(file =>
            formData.append("attachments[]", file)
        );

        const shouldOverride = ocrStatus !== "matched";

        formData.set(
            "ocr_overridden",
            shouldOverride ? 1 : 0
        );

        try {
            if (!documentType) {
                throw new Error(
                    "Please select a document type."
                );
            }

            if (isScanning) {
                throw new Error(
                    "Please allow the receipt scan to finish."
                );
            }

            if (
                !Number.isFinite(Number(amount)) ||
                Number(amount) <= 0
            ) {
                throw new Error(
                    "Please enter a valid positive amount."
                );
            }

            if (
                recordType === "monthly_receipt" &&
                formData.get("receipt_date") !== getManilaDate()
            ) {
                throw new Error(
                    "Monthly receipts must be recorded using today's date."
                );
            }

            if (monthlyReceiptExceedsBudget) {
                throw new Error(
                    "The monthly receipt exceeds the unreleased annual budget."
                );
            }

            const response = await axios.post(
                `${API_URL}revenue/add_revenue.php`,
                formData,
                {
                    headers: {
                        "Content-Type": "multipart/form-data"
                    },
                    withCredentials: true
                }
            );

            if (response?.data?.status === "revenue_recorded") {
                showToast(
                    "Revenue recorded successfully!",
                    "success"
                );

                setIsModalOpen(false);

            } else {
                setErrorMessage("Failed to record revenue.");
                showToast("Failed to record revenue.", "error");
            }

        } catch (error) {
            const message =
                error.response?.data?.message ||
                error.message ||
                "Server error. Please check your backend connection.";

            setErrorMessage(message);
            showToast(message, "error");

        } finally {
            setLoading(false);
        }
    };

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            className="revenue-modal-background"
            onClick={() => setIsModalOpen(false)}
        >
            <div
                className="revenue-modal"
                onClick={event => event.stopPropagation()}
            >
                <h2>Record Revenue</h2>

                {errorMessage && (
                    <div className="revenue-modal-error">
                        {errorMessage}
                    </div>
                )}

                <form
                    onSubmit={handleSubmit}
                    className="revenue-form"
                >
                    <label>
                        <span>Record type</span>

                        <select
                            value={recordType}
                            onChange={handleRecordTypeChange}
                        >
                            <option value="monthly_receipt">
                                Monthly fund receipt
                            </option>

                            {isTreasurer && (
                                <option value="annual_budget">
                                    Annual approved budget
                                </option>
                            )}
                        </select>
                    </label>

                    {recordType === "monthly_receipt" && (
                        <label>
                            <span>Actual receipt date</span>

                            <input
                                name="receipt_date"
                                type="date"
                                defaultValue={today}
                                min={today}
                                max={today}
                                required
                            />
                        </label>
                    )}

                    {isTreasurer &&
                        recordType === "annual_budget" && (
                            <label>
                                <span>Particular/Source</span>

                                <select
                                    name="particular"
                                    value={particular}
                                    onChange={event =>
                                        setParticular(event.target.value)
                                    }
                                >
                                    <option value="NTA">NTA</option>
                                    <option value="Local Income">Local Income</option>
                                    <option value="Others">Others</option>
                                </select>
                            </label>
                        )}

                    <label>
                        <span>
                            Document Type <small>(Required)</small>
                        </span>

                        <select
                            value={documentType}
                            onChange={handleDocumentTypeChange}
                            disabled={loading}
                            required
                        >
                            <option value="" disabled>
                                Select document type
                            </option>

                            {documentTypes.map(type => (
                                <option
                                    key={type.value}
                                    value={type.value}
                                >
                                    {type.label}
                                </option>
                            ))}
                        </select>

                        <small className="muted">
                            Select the type of document to be scanned.
                        </small>
                    </label>

                    <div className="form-group">
                        <span>
                            {recordType === "monthly_receipt"
                                ? "Receipt / Proof of Fund Release"
                                : "Primary Receipt / Voucher"}
                        </span>

                        <small className="muted">
                            {documentType
                                ? "Upload the document to automatically extract the amount."
                                : "Select a document type before uploading."}
                        </small>

                        <div
                            className={`drop-zone ${
                                isDraggingReceipt ? "dragging" : ""
                            }`}
                            onDragOver={event => {
                                event.preventDefault();

                                if (documentType && !loading) {
                                    setIsDraggingReceipt(true);
                                }
                            }}
                            onDragLeave={() =>
                                setIsDraggingReceipt(false)
                            }
                            onDrop={event => {
                                event.preventDefault();
                                setIsDraggingReceipt(false);

                                if (
                                    !loading &&
                                    event.dataTransfer.files.length > 0
                                ) {
                                    handleReceiptUpload(
                                        event.dataTransfer.files[0]
                                    );
                                }
                            }}
                        >
                            {!receiptFile && (
                                <label
                                    htmlFor={documentType && !loading
                                        ? "revenue-receipt-upload"
                                        : undefined}
                                    className="drop-zone-label"
                                    style={{
                                        cursor: documentType && !loading
                                            ? "pointer"
                                            : "not-allowed"
                                    }}
                                >
                                    <div className="drop-prompt">
                                        <UploadCloud
                                            className="drop-icon"
                                            size={24}
                                        />

                                        <p>
                                            {documentType ? (
                                                <>
                                                    Drag & drop receipt here or{" "}
                                                    <strong>browse</strong>
                                                </>
                                            ) : (
                                                "Select a document type first"
                                            )}
                                        </p>
                                    </div>
                                </label>
                            )}

                            {receiptFile && (
                                <div className="file-preview">
                                    <div
                                        style={{
                                            display: "flex",
                                            alignItems: "center",
                                            gap: "8px"
                                        }}
                                    >
                                        <FileText
                                            size={16}
                                            color="#64748b"
                                        />

                                        <span>{receiptFile.name}</span>
                                    </div>

                                    <button
                                        type="button"
                                        aria-label="Remove receipt"
                                        disabled={loading}
                                        onClick={() =>
                                            handleReceiptChange(null)
                                        }
                                    >
                                        <X size={14} />
                                    </button>
                                </div>
                            )}

                            <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.pdf"
                                className="file-input-hidden"
                                id="revenue-receipt-upload"
                                disabled={!documentType || loading}
                                onChange={event => {
                                    const file = event.target.files[0];
                                    event.target.value = "";

                                    if (file) {
                                        handleReceiptUpload(file);
                                    }
                                }}
                            />
                        </div>

                        {isScanning && (
                            <div className="ocr-scanning-text">
                                <ScanLine size={16} />
                                Extracting amount from document...
                            </div>
                        )}

                        {!isScanning && ocrStatus === "matched" && (
                            <div className="ocr-warning-box matched">
                                <div>
                                    <strong>
                                        Amount successfully extracted
                                    </strong>

                                    <p style={{ margin: "4px 0 0" }}>
                                        Detected amount: {peso(detectedAmount)}
                                    </p>

                                    {detectedLabel && (
                                        <p style={{ margin: "4px 0 0" }}>
                                            Detected label: {detectedLabel}
                                        </p>
                                    )}
                                </div>
                            </div>
                        )}

                        {!isScanning &&
                            ocrStatus === "mismatch" && (
                                <div className="ocr-warning-box mismatch">
                                    <strong>Amount modified</strong>

                                    <p style={{ margin: "4px 0 0" }}>
                                        OCR detected {peso(detectedAmount)}.
                                        This transaction will require manual verification.
                                    </p>
                                </div>
                            )}

                        {!isScanning &&
                            ocrStatus === "unreadable" && (
                                <div className="ocr-warning-box mismatch">
                                    <strong>
                                        Automatic extraction unavailable
                                    </strong>

                                    <p style={{ margin: "4px 0 0" }}>
                                        {scanReason === "unsupported"
                                            ? "Automatic scanning supports JPG and PNG receipts. Upload an image or enter the amount manually."
                                            : scanReason === "ambiguous"
                                                ? "Multiple possible totals were detected. Please review the document and enter the correct amount."
                                                : "The document total could not be identified. Upload a clearer image or enter the amount manually."}
                                    </p>

                                    <p style={{ margin: "4px 0 0" }}>
                                        Manual verification will be required.
                                    </p>
                                </div>
                            )}
                    </div>

                    <label>
                        <span>Amount (₱)</span>

                        <CurrencyInput
                            name="amount"
                            value={amount}
                            onChange={setAmount}
                            min={0.01}
                            disabled={isScanning}
                            required
                        />

                        <small className="muted">
                            {isScanning
                                ? "Waiting for OCR result..."
                                : detectedAmount !== null
                                    ? "Review the extracted amount before saving."
                                    : "Upload a receipt for automatic extraction or enter the amount manually."}
                        </small>

                        {recordType === "monthly_receipt" &&
                            unreleasedAnnualBudget !== null && (
                                <small
                                    className={
                                        monthlyReceiptExceedsBudget
                                            ? "revenue-modal-error"
                                            : "muted"
                                    }
                                >
                                    Unreleased annual budget: {peso(unreleasedAnnualBudget)}
                                </small>
                            )}

                        {monthlyReceiptExceedsBudget && (
                            <small className="revenue-modal-error">
                                The receipt amount cannot exceed the unreleased annual budget.
                            </small>
                        )}
                    </label>

                    {recordType === "monthly_receipt" ? (
                        <label>
                            <span>Description/source</span>

                            <input
                                name="source"
                                type="text"
                                placeholder="e.g., January fund release"
                                required
                            />
                        </label>
                    ) : particular === "Others" && (
                        <label>
                            <span>Specific Revenue Particular/Source</span>

                            <input
                                name="source"
                                type="text"
                                value={customSource}
                                onChange={event =>
                                    setCustomSource(event.target.value)
                                }
                                placeholder="e.g., Service Fee"
                                required
                            />
                        </label>
                    )}

                    <div className="form-group">
                        <span>
                            Supporting Documents{" "}
                            <small>(Required)</small>
                        </span>

                        <div
                            className={`drop-zone ${
                                isDraggingDocs ? "dragging" : ""
                            }`}
                            onDragOver={event => {
                                event.preventDefault();
                                setIsDraggingDocs(true);
                            }}
                            onDragLeave={() =>
                                setIsDraggingDocs(false)
                            }
                            onDrop={event => {
                                event.preventDefault();
                                setIsDraggingDocs(false);

                                if (event.dataTransfer.files.length > 0) {
                                    setSupportingFiles(prev => [
                                        ...prev,
                                        ...Array.from(event.dataTransfer.files)
                                    ]);
                                }
                            }}
                        >
                            <label
                                htmlFor="revenue-docs-upload"
                                className="drop-zone-label"
                            >
                                <div className="drop-prompt">
                                    <UploadCloud
                                        className="drop-icon"
                                        size={24}
                                    />

                                    <p>
                                        Drag & drop additional documents here or{" "}
                                        <strong>browse</strong>
                                    </p>
                                </div>
                            </label>

                            <input
                                type="file"
                                multiple
                                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                className="file-input-hidden"
                                id="revenue-docs-upload"
                                onChange={event =>
                                    setSupportingFiles(
                                        Array.from(event.target.files)
                                    )
                                }
                            />

                            {supportingFiles.length > 0 && (
                                <ul className="selected-files-list">
                                    {supportingFiles.map((file, index) => (
                                        <li key={`${file.name}-${index}`}>
                                            <div
                                                style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "8px"
                                                }}
                                            >
                                                <FileText
                                                    size={14}
                                                    color="#64748b"
                                                />

                                                <span>{file.name}</span>
                                            </div>

                                            <button
                                                type="button"
                                                aria-label="Remove supporting document"
                                                onClick={() =>
                                                    setSupportingFiles(prev =>
                                                        prev.filter((_, i) => i !== index)
                                                    )
                                                }
                                            >
                                                <X size={12} />
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>

                    <div className="revenue-modal-actions">
                        <button
                            type="button"
                            className="btn-cancel"
                            onClick={() => setIsModalOpen(false)}
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            className="btn-save"
                            disabled={
                                loading ||
                                isScanning ||
                                !documentType ||
                                monthlyReceiptExceedsBudget
                            }
                        >
                            {loading ? "Saving..." : "Save Revenue"}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}