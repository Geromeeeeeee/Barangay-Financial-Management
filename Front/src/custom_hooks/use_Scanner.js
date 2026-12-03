import { createWorker } from "tesseract.js";

const documentPriorities = {
    official_receipt: [
        {
            rank: 6,
            pattern: /^(total\s+amount\s+paid|amount\s+paid|total\s+payment)\b/i
        },
        {
            rank: 5,
            pattern: /^(total\s+amount|grand\s+total|net\s+amount)\b/i
        }
    ],

    sales_invoice: [
        {
            rank: 6,
            pattern: /^(total\s+amount\s+due|net\s+amount\s+due|grand\s+total|amount\s+due|total\s+payable)\b/i
        },
        {
            rank: 5,
            pattern: /^(invoice\s+total|total\s+sales|net\s+sales|total\s+amount)\b/i
        }
    ],

    disbursement_voucher: [
        {
            rank: 6,
            pattern: /^(net\s+amount\s+payable|net\s+amount\s+due|net\s+amount|net\s+payable|amount\s+payable)\b/i
        },
        {
            rank: 5,
            pattern: /^(total\s+amount|voucher\s+amount|amount\s+due|gross\s+amount)\b/i
        }
    ],

    bank_deposit_slip: [
        {
            rank: 6,
            pattern: /^(total\s+deposit\s+amount|total\s+amount\s+deposited|total\s+deposit|amount\s+deposited|deposit\s+amount)\b/i
        },
        {
            rank: 5,
            pattern: /^(total\s+amount|total\s+cash\s+deposit)\b/i
        }
    ],

    electronic_payment_receipt: [
        {
            rank: 6,
            pattern: /^(total\s+amount\s+sent|total\s+amount\s+received|total\s+amount\s+paid|total\s+payment)\b/i
        },
        {
            rank: 5,
            pattern: /^(amount\s+sent|amount\s+received|amount\s+paid|transaction\s+amount|transfer\s+amount)\b/i
        }
    ],

    fund_release_document: [
        {
            rank: 6,
            pattern: /^(total\s+amount\s+released|total\s+funds\s+released|amount\s+released|net\s+amount\s+released|funds\s+released)\b/i
        },
        {
            rank: 5,
            pattern: /^(release\s+amount|amount\s+of\s+release|total\s+amount|net\s+amount)\b/i
        }
    ],

    other: []
};

const generalPriorities = [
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
    const cleaned = String(text || "")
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

const parseTotalAmount = (text, documentType = "other") => {
    const lines = text
        .split(/\r?\n/)
        .map(line => line.trim())
        .filter(Boolean);

    const specificPriorities =
        documentPriorities[documentType] || [];

    const priorities = [
        ...specificPriorities,
        ...generalPriorities
    ].sort((a, b) => b.rank - a.rank);

    const candidates = [];

    let highestUnresolvedRank = 0;

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (
            /^(sub\s*total|vat|tax|discount|change|cash\s+tendered|cash\s+received|reference|ref\b|receipt\s+no|invoice\s+no|balance|transaction\s+id|service\s+fee|transaction\s+fee|amount\s+in\s+words)\b/i.test(line)
        ) {
            continue;
        }

        for (const priority of priorities) {
            const labelMatch = line.match(priority.pattern);

            if (!labelMatch) continue;

            const remainingText = line
                .slice(labelMatch[0].length)
                .replace(/^[\s:=]+/, "")
                .trim();

            let detectedAmount = parseMoney(remainingText);

            if (
                detectedAmount === null &&
                /^(?:PHP|₱|P)?$/i.test(remainingText) &&
                i + 1 < lines.length
            ) {
                detectedAmount = parseMoney(lines[i + 1]);
            }

            if (detectedAmount !== null) {
                candidates.push({
                    amount: detectedAmount,
                    rank: priority.rank,
                    label: labelMatch[0]
                });

                break;
            }

            if (/^(?:PHP|₱|P)?\s*[\d,.]*$/i.test(remainingText)) {
                highestUnresolvedRank = Math.max(
                    highestUnresolvedRank,
                    priority.rank
                );
            }
        }
    }

    if (candidates.length === 0) {
        return {
            amount: null,
            ambiguous: false,
            label: null
        };
    }

    const highestRank = Math.max(
        ...candidates.map(candidate => candidate.rank)
    );

    if (highestUnresolvedRank > highestRank) {
        return {
            amount: null,
            ambiguous: false,
            label: null
        };
    }

    const bestCandidates = candidates.filter(
        candidate => candidate.rank === highestRank
    );

    const bestAmounts = [
        ...new Set(
            bestCandidates.map(candidate => candidate.amount)
        )
    ];

    if (bestAmounts.length !== 1) {
        return {
            amount: null,
            ambiguous: true,
            label: null
        };
    }

    return {
        amount: bestAmounts[0],
        ambiguous: false,
        label: bestCandidates[0].label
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

export const scanReceiptImage = async (
    imageFile,
    documentType = "other"
) => {
    const worker = await createWorker("eng");

    try {
        await worker.setParameters({
            tessedit_pageseg_mode: "6"
        });

        const originalResult = await worker.recognize(imageFile);

        let text = originalResult.data.text || "";

        let result = parseTotalAmount(
            text,
            documentType
        );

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

                const parsedResult = parseTotalAmount(
                    processedText,
                    documentType
                );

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
            detectedLabel: result.label,
            documentType,
            ambiguous: result.ambiguous
        };

    } finally {
        await worker.terminate();
    }
};