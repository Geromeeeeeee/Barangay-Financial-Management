import { useCallback, useEffect, useRef, useState } from "react";
import { scanReceiptImage } from "./use_Scanner";

export default function useVerifyReceipt({
    setOcrStatus,
    setIsScanning,
    setReceiptFile,
    setAmount,
    amount,
    receiptFile
}) {
    const [scanResult, setScanResult] = useState(null);
    const scanId = useRef(0);

    const handleReceiptChange = useCallback(async (file) => {
        const currentScanId = ++scanId.current;

        setReceiptFile(file || null);
        setAmount("");
        setScanResult(null);
        setOcrStatus("idle");
        setIsScanning(false);

        if (!file) return;

        const isImage =
            file.type.startsWith("image/") ||
            (!file.type && /\.(jpg|jpeg|png)$/i.test(file.name));

        if (!isImage) {
            setScanResult({
                file,
                detectedAmount: null,
                reason: "unsupported"
            });

            setOcrStatus("unreadable");
            return;
        }

        try {
            setIsScanning(true);

            const {
                likelyTotal,
                ambiguous
            } = await scanReceiptImage(file);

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
                    detectedAmount: null,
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
                detectedAmount: Number(rawAmount),
                reason: null
            });

            setAmount(rawAmount);
            setOcrStatus("matched");

        } catch (error) {
            if (currentScanId !== scanId.current) return;

            console.error("OCR Error:", error);

            setScanResult({
                file,
                detectedAmount: null,
                reason: "unreadable"
            });

            setOcrStatus("unreadable");

        } finally {
            if (currentScanId === scanId.current) {
                setIsScanning(false);
            }
        }

    }, [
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
            scanResult.file !== receiptFile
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
        scanResult,
        setOcrStatus
    ]);

    useEffect(() => {
        return () => {
            scanId.current += 1;
        };
    }, []);

    const currentResult =
        scanResult?.file === receiptFile
            ? scanResult
            : null;

    return {
        handleReceiptChange,
        detectedAmount: currentResult?.detectedAmount ?? null,
        scanReason: currentResult?.reason ?? null
    };
}