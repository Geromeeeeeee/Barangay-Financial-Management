import { createWorker } from "tesseract.js";

const preprocessImage = (file) => {
    return new Promise((resolve, reject) => {
        const img = new Image();
        const url = URL.createObjectURL(file);

        img.onload = () => {
            try {
                const canvas = document.createElement("canvas");
                const ctx = canvas.getContext("2d");

                canvas.width = img.naturalWidth;
                canvas.height = img.naturalHeight;

                ctx.fillStyle = "#ffffff";
                ctx.fillRect(0, 0, canvas.width, canvas.height);
                ctx.drawImage(img, 0, 0);

                const imageData = ctx.getImageData(
                    0,
                    0,
                    canvas.width,
                    canvas.height
                );

                const data = imageData.data;

                for (let i = 0; i < data.length; i += 4) {
                    const gray =
                        0.299 * data[i] +
                        0.587 * data[i + 1] +
                        0.114 * data[i + 2];

                    const value = gray > 160 ? 255 : 0;

                    data[i] = value;
                    data[i + 1] = value;
                    data[i + 2] = value;
                }

                ctx.putImageData(imageData, 0, 0);

                canvas.toBlob(
                    blob => resolve(blob || file),
                    "image/png"
                );

            } catch (error) {
                reject(error);
            } finally {
                URL.revokeObjectURL(url);
            }
        };

        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("Unable to load receipt image."));
        };

        img.src = url;
    });
};

const parseMoney = (text) => {
    const cleaned = text
        .trim()
        .replace(/^[\s:=]+/, "")
        .trim();

    const match = cleaned.match(
        /^(?:PHP|₱|P)?\s*((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?)\s*(?:PHP|₱)?$/i
    );

    if (!match) return null;

    const amount = Number(
        match[1].replace(/,/g, "")
    );

    if (
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !Number.isSafeInteger(Math.round(amount * 100))
    ) {
        return null;
    }

    return Number(amount.toFixed(2));
};

const parseTotalAmount = (text) => {
    const lines = text
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

    const priorities = [
        {
            rank: 4,
            pattern: /^(total\s+amount\s+sent|total\s+amount\s+received|total\s+amount\s+paid|total\s+amount\s+due|grand\s+total|amount\s+due|net\s+amount\s+due|total\s+payable|net\s+payable|total\s+due)\b/i
        },
        {
            rank: 3,
            pattern: /^(total\s+amount|amount\s+sent|amount\s+received|amount\s+paid|total\s+payment|net\s+amount|net\s+total)\b/i
        },
        {
            rank: 2,
            pattern: /^total\b/i
        },
        {
            rank: 1,
            pattern: /^amount\b/i
        }
    ];

    const candidates = [];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (
            /^(sub\s*total|vat|tax|discount|change|cash\s+tendered|cash\s+received|reference|ref\b|receipt\s+no|invoice\s+no|balance|transaction\s+id|service\s+fee|transaction\s+fee)\b/i.test(line)
        ) {
            continue;
        }

        for (const priority of priorities) {
            const labelMatch = line.match(
                priority.pattern
            );

            if (!labelMatch) continue;

            const remainingText = line
                .slice(labelMatch[0].length)
                .replace(/^[\s:=]+/, "")
                .trim();

            let detectedAmount = parseMoney(
                remainingText
            );

            if (
                detectedAmount === null &&
                /^(?:PHP|₱|P)?$/i.test(remainingText) &&
                i + 1 < lines.length
            ) {
                detectedAmount = parseMoney(
                    lines[i + 1]
                );
            }

            if (detectedAmount !== null) {
                candidates.push({
                    amount: detectedAmount,
                    rank: priority.rank,
                    label: labelMatch[0]
                });

                break;
            }
        }
    }

    if (candidates.length === 0) {
        return {
            amount: null,
            ambiguous: false
        };
    }

    const highestRank = Math.max(
        ...candidates.map(candidate => candidate.rank)
    );

    const bestAmounts = [
        ...new Set(
            candidates
                .filter(candidate =>
                    candidate.rank === highestRank
                )
                .map(candidate => candidate.amount)
        )
    ];

    if (bestAmounts.length !== 1) {
        return {
            amount: null,
            ambiguous: true
        };
    }

    return {
        amount: bestAmounts[0],
        ambiguous: false
    };
};

const extractNumbers = (text) => {
    const matches = text.match(
        /\b(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?\b/g
    ) || [];

    return matches
        .map(value =>
            Number(value.replace(/,/g, ""))
        )
        .filter(Number.isFinite);
};

export const scanReceiptImage = async (imageFile) => {
    const worker = await createWorker("eng");

    try {
        await worker.setParameters({
            tessedit_pageseg_mode: "6"
        });

        const originalResult = await worker.recognize(
            imageFile
        );

        let text = originalResult.data.text || "";

        let result = parseTotalAmount(text);

        if (
            result.amount === null &&
            !result.ambiguous
        ) {
            try {
                const processedFile =
                    await preprocessImage(imageFile);

                const processedResult =
                    await worker.recognize(processedFile);

                const processedText =
                    processedResult.data.text || "";

                const parsedResult =
                    parseTotalAmount(processedText);

                if (
                    parsedResult.amount !== null ||
                    parsedResult.ambiguous
                ) {
                    text = processedText;
                    result = parsedResult;
                }

            } catch (error) {
                console.warn(
                    "Receipt preprocessing failed:",
                    error
                );
            }
        }

        return {
            rawText: text,
            extractedNumbers: extractNumbers(text),
            likelyTotal: result.amount,
            ambiguous: result.ambiguous
        };

    } finally {
        await worker.terminate();
    }
};