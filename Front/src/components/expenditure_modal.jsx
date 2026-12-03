import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { UploadCloud, FileText, X, ScanLine } from "lucide-react";
import "../styles/expenditure.css";
import "../styles/expenditure_reserve.css";
import useSubmitExpenditure from "../custom_hooks/use_submitExpenditure";
import { useToast } from "../context/toast_context";
import useVerifyReceipt from "../custom_hooks/use_verify_receipt";
import CurrencyInput from "./currency_input";

const documentTypes = [
    { value: "official_receipt", label: "Official Receipt" },
    { value: "sales_invoice", label: "Sales Invoice" },
    { value: "disbursement_voucher", label: "Disbursement Voucher" },
    { value: "electronic_payment_receipt", label: "Electronic Payment Receipt" },
    { value: "other", label: "Others" }
];

const peso = (value) =>
    `₱${Number(value).toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;

const toCents = (value) => {
    const number = Number(value);

    return Number.isFinite(number)
        ? Math.round(number * 100)
        : 0;
};

export default function ExpenditureModal({
    setIsModalOpen,
    monthlyAllocations = []
}) {
    const [loading, setLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState("");
    const [successMessage, setSuccessMessage] = useState("");

    const [receiptFile, setReceiptFile] = useState(null);
    const [supportingFiles, setSupportingFiles] = useState([]);
    const [documentType, setDocumentType] = useState("");

    const [amount, setAmount] = useState("");
    const [selectedAllocationId, setSelectedAllocationId] = useState("");

    const [isScanning, setIsScanning] = useState(false);
    const [ocrStatus, setOcrStatus] = useState("idle");

    const [isDraggingReceipt, setIsDraggingReceipt] = useState(false);
    const [isDraggingDocs, setIsDraggingDocs] = useState(false);

    const { showToast } = useToast();

    const { handleSubmit } = useSubmitExpenditure({
        setLoading,
        setErrorMessage,
        receiptFile,
        supportingFiles,
        setSuccessMessage,
        ocrStatus
    });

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

    const availableAllocations = monthlyAllocations.filter(
        allocation =>
            allocation.is_active !== false &&
            allocation.is_spendable === true &&
            Number(allocation.remaining_amount) > 0
    );

    const selectedAllocation = availableAllocations.find(
        allocation =>
            String(allocation.id) === String(selectedAllocationId)
    );

    const numericAmount = Math.max(
        0,
        toCents(amount)
    );

    const allocationRemaining = Math.max(
        0,
        toCents(selectedAllocation?.remaining_amount)
    );

    const reserveRequired = selectedAllocation
        ? Math.max(0, numericAmount - allocationRemaining)
        : 0;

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

    useEffect(() => {
        if (successMessage) {
            showToast(successMessage, "success");
            setIsModalOpen(false);
        }
    }, [successMessage, setIsModalOpen, showToast]);

    const submit = (event) => {
        event.preventDefault();
        setErrorMessage("");

        if (!documentType) {
            setErrorMessage(
                "Please select a document type."
            );

            return;
        }

        if (isScanning) {
            setErrorMessage(
                "Please allow the receipt scan to finish."
            );

            return;
        }

        if (!receiptFile) {
            setErrorMessage(
                "Please upload the required financial document."
            );

            return;
        }

        if (!selectedAllocation) {
            setErrorMessage(
                "Please select an available monthly allocation."
            );

            return;
        }

        if (
            !Number.isFinite(Number(amount)) ||
            Number(amount) <= 0
        ) {
            setErrorMessage(
                "Please enter a valid positive amount."
            );

            return;
        }

        return handleSubmit(event);
    };

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            className="expenditure-modal-background"
            onClick={() => setIsModalOpen(false)}
        >
            <div
                className="expenditure-modal"
                onClick={event => event.stopPropagation()}
            >
                <h2>Record Expenditure</h2>

                {availableAllocations.length === 0 && (
                    <div className="expenditure-modal-error">
                        No available monthly allocations exist for this budget item.
                    </div>
                )}

                {errorMessage && (
                    <div className="expenditure-modal-error">
                        {errorMessage}
                    </div>
                )}

                <form
                    onSubmit={submit}
                    className="expenditure-form"
                >
                    <label>
                        <span>Monthly allocation</span>

                        <select
                            name="monthly_allocation_id"
                            value={selectedAllocationId}
                            onChange={event => {
                                setSelectedAllocationId(event.target.value);
                                setErrorMessage("");
                            }}
                            required
                        >
                            <option value="">
                                Select a monthly allocation
                            </option>

                            {availableAllocations.map(allocation => (
                                <option
                                    key={allocation.id}
                                    value={allocation.id}
                                >
                                    {allocation.category_name} / {allocation.subcategory_name} — {allocation.allocation_date}
                                </option>
                            ))}
                        </select>

                        {selectedAllocation && (
                            <small className="muted">
                                Remaining allocation: {peso(allocationRemaining / 100)}
                            </small>
                        )}
                    </label>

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
                            Primary Financial Document{" "}
                            <small>(Required)</small>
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
                                        ? "receipt-upload"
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

                                        <span>
                                            {receiptFile.name}
                                        </span>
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
                                accept=".jpg,.jpeg,.png,application/pdf"
                                className="file-input-hidden"
                                id="receipt-upload"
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

                        {!isScanning &&
                            ocrStatus === "matched" && (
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
                                    ? "Review the extracted amount before confirming."
                                    : "Upload a receipt for automatic extraction or enter the amount manually."}
                        </small>

                        {!isScanning &&
                            selectedAllocation &&
                            reserveRequired > 0 && (
                                <small
                                    className="reserve-expenditure-warning"
                                    aria-live="polite"
                                >
                                    This expenditure requires{" "}

                                    <strong>
                                        {peso(reserveRequired / 100)}
                                    </strong>

                                    {" "}from previously unspent funds, subject to available balance.
                                </small>
                            )}
                    </label>

                    <label>
                        <span>Description</span>

                        <input
                            name="description"
                            type="text"
                            placeholder="e.g., Community supplies"
                            required
                        />
                    </label>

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
                                htmlFor="docs-upload"
                                className="drop-zone-label"
                            >
                                <div className="drop-prompt">
                                    <UploadCloud
                                        className="drop-icon"
                                        size={24}
                                    />

                                    <p>
                                        Drag & drop documents here or{" "}
                                        <strong>browse</strong>
                                    </p>
                                </div>
                            </label>

                            <input
                                type="file"
                                multiple
                                accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                                className="file-input-hidden"
                                id="docs-upload"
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

                                                <span>
                                                    {file.name}
                                                </span>
                                            </div>

                                            <button
                                                type="button"
                                                aria-label="Remove supporting document"
                                                onClick={() =>
                                                    setSupportingFiles(prev =>
                                                        prev.filter(
                                                            (_, i) => i !== index
                                                        )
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

                    <div className="expenditure-modal-actions">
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
                                availableAllocations.length === 0 ||
                                isScanning ||
                                !documentType ||
                                !receiptFile
                            }
                        >
                            {loading ? "Saving..." : "Confirm"}
                        </button>
                    </div>
                </form>
            </div>
        </div>,
        document.body
    );
}