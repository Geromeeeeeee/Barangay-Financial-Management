export default function usePagination({ currentPage, filters, records, amountField = "amount" }) {
    const pageSize = filters.show === "all"
        ? Math.max(1, records.length)
        : Number(filters.show) || 10;

    const totalPages = Math.max(
        1,
        Math.ceil(records.length / pageSize)
    );

    const startIndex = (currentPage - 1) * pageSize;

    const displayedRecords = records.slice(
        startIndex,
        startIndex + pageSize
    );

    const sumAmounts = (list) =>
        list.reduce((sum, item) => sum + (Number(item[amountField]) || 0), 0);
    
    const displayedTotal = sumAmounts(displayedRecords);
    const filteredTotal = sumAmounts(records);

    return { totalPages, displayedRecords, displayedTotal, filteredTotal };
}