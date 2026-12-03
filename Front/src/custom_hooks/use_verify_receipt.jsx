import { useCallback, useEffect, useRef, useState } from "react";
import { scanReceiptImage } from "./use_Scanner";

export default function useVerifyReceipt({
    setOcrStatus,
    setIsScanning,
    setReceiptFile,
    setAmount,
    amount,
    receiptFile,
    documentType = "other"
}) {
    const [scanResult, setScanResult] = useState(null);
    const scanId = useRef(0);

    const handleReceiptChange = useCallback(async (
        file,
        selectedType = documentType
    ) => {
        const currentScanId = ++scanId.current;

        setReceiptFile(file || null);
        setAmount("");
        setScanResult(null);
        setOcrStatus("idle");
        setIsScanning(false);

        if (!file) return;

        if (!selectedType) {
            setScanResult({
                file,
                documentType: selectedType,
                detectedAmount: null,
                detectedLabel: null,
                reason: "missing_type"
            });

            setOcrStatus("unreadable");
            return;
        }

        const isImage =
            String(file.type || "").startsWith("image/") ||
            (!file.type && /\.(jpg|jpeg|png)$/i.test(file.name));

        if (!isImage) {
            setScanResult({
                file,
                documentType: selectedType,
                detectedAmount: null,
                detectedLabel: null,
                reason: "unsupported"
            });

            setOcrStatus("unreadable");
            return;
        }

        try {
            setIsScanning(true);

            const {
                likelyTotal,
                ambiguous,
                detectedLabel
            } = await scanReceiptImage(
                file,
                selectedType
            );

            if (currentScanId !== scanId.current) return;

            const numericAmount = Number(likelyTotal);

            if (
                likelyTotal === null ||
                likelyTotal === undefined ||
                !Number.isFinite(numericAmount) ||
                numericAmount <= 0
            ) {
                setScanResult({
                    file,
                    documentType: selectedType,
                    detectedAmount: null,
                    detectedLabel: null,
                    reason: ambiguous
                        ? "ambiguous"
                        : "unreadable"
                });

                setOcrStatus("unreadable");
                return;
            }

            const rawAmount = numericAmount.toFixed(2);

            setScanResult({
                file,
                documentType: selectedType,
                detectedAmount: Number(rawAmount),
                detectedLabel: detectedLabel || null,
                reason: null
            });

            setAmount(rawAmount);
            setOcrStatus("matched");

        } catch (error) {
            if (currentScanId !== scanId.current) return;

            console.error("OCR Error:", error);

            setScanResult({
                file,
                documentType: selectedType,
                detectedAmount: null,
                detectedLabel: null,
                reason: "unreadable"
            });

            setOcrStatus("unreadable");

        } finally {
            if (currentScanId === scanId.current) {
                setIsScanning(false);
            }
        }

    }, [
        documentType,
        setReceiptFile,
        setAmount,
        setOcrStatus,
        setIsScanning
    ]);

    useEffect(() => {
        if (!receiptFile) {
            setOcrStatus("idle");
            return;
        }

        if (
            !scanResult ||
            scanResult.file !== receiptFile ||
            scanResult.documentType !== documentType
        ) {
            return;
        }

        if (scanResult.detectedAmount === null) {
            setOcrStatus("unreadable");
            return;
        }

        const numericAmount = Number(amount);

        const isMatched =
            String(amount).trim() !== "" &&
            Number.isFinite(numericAmount) &&
            Math.round(numericAmount * 100) ===
            Math.round(scanResult.detectedAmount * 100);

        setOcrStatus(
            isMatched ? "matched" : "mismatch"
        );

    }, [
        amount,
        receiptFile,
        documentType,
        scanResult,
        setOcrStatus
    ]);

    useEffect(() => {
        return () => {
            scanId.current += 1;
        };
    }, []);

    const currentResult =
        scanResult?.file === receiptFile &&
        scanResult?.documentType === documentType
            ? scanResult
            : null;

    return {
        handleReceiptChange,
        detectedAmount: currentResult?.detectedAmount ?? null,
        detectedLabel: currentResult?.detectedLabel ?? null,
        scanReason: currentResult?.reason ?? null
    };
}