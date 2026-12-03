<?php

session_start();
require_once '../../header.php';
require_once '../../classes/budget.php';

if (!isset($_SESSION['uid'])) {
    http_response_code(401);

    echo json_encode([
        'success' => false,
        'message' => 'Authentication required.'
    ]);

    exit();
}

$role = strtolower((string)($_SESSION['role'] ?? ''));
$allowedRoles = ['staff', 'treasurer', 'sk_chairman'];

if (!in_array($role, $allowedRoles, true)) {
    http_response_code(403);

    echo json_encode([
        'success' => false,
        'message' => 'You are not authorized to view reports.'
    ]);

    exit();
}

$month = (int)($_GET['month'] ?? date('m'));
$year = (int)($_GET['year'] ?? date('Y'));
$report = (string)($_GET['report'] ?? 'financial');

try {
    if ($month < 1 || $month > 12 || $year < 1) {
        throw new InvalidArgumentException('Invalid reporting period.');
    }

    if ($report === 'category') {
        $categoryFilter = $role === 'sk_chairman'
            ? "WHERE UPPER(TRIM(c.name)) IN ('SK', 'SANGGUNIANG KABATAAN')"
            : "";

        $stmt = $pdo->prepare("
            SELECT
                c.id AS category_id,
                c.name AS category_name,
                e.id,
                e.created_at,
                e.description,
                e.amount,
                COALESCE(s.name, 'No budget item') AS subcategory_name
            FROM budget_categories c
            LEFT JOIN expenditures e
                ON e.category_id = c.id
                AND MONTH(e.created_at) = :month
                AND YEAR(e.created_at) = :year
                AND e.status = 'verified'
            LEFT JOIN budget_subcategories s
                ON s.id = e.subcategory_id
                AND s.category_id = c.id
            {$categoryFilter}
            ORDER BY c.id, e.created_at, e.id
        ");

        $stmt->execute([
            'month' => $month,
            'year' => $year
        ]);

        $categoryReports = [];

        foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $categoryId = (int)$row['category_id'];

            if (!isset($categoryReports[$categoryId])) {
                $categoryReports[$categoryId] = [
                    'category_id' => $categoryId,
                    'category_name' => $row['category_name'],
                    'expenditures' => [],
                    'total_expenditure' => 0.00
                ];
            }

            if ($row['id'] === null) {
                continue;
            }

            $categoryReports[$categoryId]['expenditures'][] = [
                'id' => (int)$row['id'],
                'expenditure_date' => $row['created_at'],
                'subcategory_name' => $row['subcategory_name'],
                'description' => $row['description'],
                'amount' => (float)$row['amount']
            ];

            $categoryReports[$categoryId]['total_expenditure'] +=
                (float)$row['amount'];
        }

        echo json_encode([
            'success' => true,
            'report' => 'category',
            'month' => $month,
            'year' => $year,
            'categoryReports' => array_values($categoryReports)
        ]);

        exit();
    }

    $annualIncome = Budget::income($pdo, $year);

    $stmt = $pdo->prepare("
        SELECT source, SUM(amount) AS total_amount, COUNT(*) AS entry_count
        FROM revenues
        WHERE record_type = 'annual_budget'
          AND status = 'verified'
          AND YEAR(created_at) = :year
        GROUP BY source
        ORDER BY total_amount DESC
    ");

    $stmt->execute(['year' => $year]);

    $annualRevenues = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $stmt = $pdo->prepare("
        SELECT id, receipt_date, source, amount
        FROM revenues
        WHERE record_type = 'monthly_receipt'
          AND status = 'verified'
          AND MONTH(receipt_date) = :month
          AND YEAR(receipt_date) = :year
        ORDER BY receipt_date, id
    ");

    $stmt->execute([
        'month' => $month,
        'year' => $year
    ]);

    $monthlyReceipts = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $stmt = $pdo->prepare("
        SELECT a.id, a.revenue_id, a.subcategory_id,
               a.amount, a.allocation_date,
               r.receipt_date, r.source AS receipt_source,
               c.name AS category_name,
               s.name AS subcategory_name
        FROM monthly_subcategory_allocations a
        JOIN revenues r ON r.id = a.revenue_id
        JOIN budget_subcategories s ON s.id = a.subcategory_id
        JOIN budget_categories c ON c.id = s.category_id
        WHERE r.record_type = 'monthly_receipt'
          AND r.status = 'verified'
          AND MONTH(a.allocation_date) = :month
          AND YEAR(a.allocation_date) = :year
        ORDER BY a.allocation_date, a.id
    ");

    $stmt->execute([
        'month' => $month,
        'year' => $year
    ]);

    $monthlyAllocations = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $stmt = $pdo->prepare("
        SELECT r.id, r.receipt_date, r.source, r.amount,
               COALESCE(SUM(a.amount), 0) AS allocated_amount,
               r.amount - COALESCE(SUM(a.amount), 0) AS unallocated_amount
        FROM revenues r
        LEFT JOIN monthly_subcategory_allocations a
            ON a.revenue_id = r.id
        WHERE r.record_type = 'monthly_receipt'
          AND r.status = 'verified'
          AND YEAR(r.receipt_date) = :year
        GROUP BY r.id, r.receipt_date, r.source, r.amount
        ORDER BY r.receipt_date, r.id
    ");

    $stmt->execute(['year' => $year]);

    $receiptBalances = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $stmt = $pdo->prepare("
        SELECT COALESCE(c.name, 'Uncategorized') AS category_name,
               COALESCE(s.name, 'No budget item') AS subcategory_name,
               SUM(e.amount) AS total_amount,
               COUNT(*) AS entry_count,
               SUM(
                   CASE WHEN e.monthly_allocation_id IS NOT NULL
                   THEN e.amount ELSE 0 END
               ) AS monthly_linked_amount,
               SUM(
                   CASE WHEN e.monthly_allocation_id IS NULL
                   THEN e.amount ELSE 0 END
               ) AS legacy_amount
        FROM expenditures e
        LEFT JOIN budget_categories c ON c.id = e.category_id
        LEFT JOIN budget_subcategories s ON s.id = e.subcategory_id
        WHERE MONTH(e.created_at) = :month
          AND YEAR(e.created_at) = :year
          AND e.status = 'verified'
        GROUP BY c.name, s.name
        ORDER BY total_amount DESC
    ");

    $stmt->execute([
        'month' => $month,
        'year' => $year
    ]);

    $expenditureBreakdown = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $stmt = $pdo->prepare("
        SELECT e.id, e.created_at, e.description, e.amount,
               e.monthly_allocation_id,
               COALESCE(c.name, 'Uncategorized') AS category_name,
               COALESCE(s.name, 'No budget item') AS subcategory_name,
               a.amount AS allocation_amount,
               a.allocation_date,
               r.source AS receipt_source,
               r.receipt_date
        FROM expenditures e
        LEFT JOIN monthly_subcategory_allocations a
            ON a.id = e.monthly_allocation_id
        LEFT JOIN revenues r ON r.id = a.revenue_id
        LEFT JOIN budget_categories c ON c.id = e.category_id
        LEFT JOIN budget_subcategories s ON s.id = e.subcategory_id
        WHERE MONTH(e.created_at) = :month
          AND YEAR(e.created_at) = :year
        ORDER BY e.created_at, e.id
    ");

    $stmt->execute([
        'month' => $month,
        'year' => $year
    ]);

    $expenditureDetails = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $stmt = $pdo->prepare("
        SELECT a.id, a.amount, a.allocation_date, a.subcategory_id,
               r.receipt_date, r.source AS receipt_source,
               c.name AS category_name,
               s.name AS subcategory_name,
               COALESCE(SUM(e.amount), 0) AS expenditure_amount
        FROM monthly_subcategory_allocations a
        JOIN revenues r ON r.id = a.revenue_id
        JOIN budget_subcategories s ON s.id = a.subcategory_id
        JOIN budget_categories c ON c.id = s.category_id
        LEFT JOIN expenditures e
            ON e.monthly_allocation_id = a.id
            AND e.status = 'verified'
        WHERE r.record_type = 'monthly_receipt'
          AND r.status = 'verified'
          AND YEAR(a.allocation_date) = :year
        GROUP BY
            a.id,
            a.amount,
            a.allocation_date,
            a.subcategory_id,
            r.receipt_date,
            r.source,
            c.name,
            s.name
        ORDER BY a.allocation_date, a.id
    ");

    $stmt->execute(['year' => $year]);

    $rawUtilization = $stmt->fetchAll(PDO::FETCH_ASSOC);

    $allocationUtilization = [];

    foreach ($rawUtilization as $row) {
        $allocated = (float)$row['amount'];
        $spent = (float)$row['expenditure_amount'];

        $excessStmt = $pdo->prepare("
            SELECT COALESCE(SUM(a2.amount), 0) - COALESCE((
                SELECT SUM(e2.amount)
                FROM expenditures e2
                JOIN monthly_subcategory_allocations a3
                    ON e2.monthly_allocation_id = a3.id
                WHERE a3.allocation_date < :expenditure_date
                  AND e2.status = 'verified'
            ), 0)
            FROM monthly_subcategory_allocations a2
            WHERE a2.allocation_date < :allocation_date
        ");

        $excessStmt->execute([
            'expenditure_date' => $row['allocation_date'],
            'allocation_date' => $row['allocation_date']
        ]);

        $previousExcess = (float)$excessStmt->fetchColumn();

        if ($previousExcess < 0) {
            $previousExcess = 0;
        }

        $totalAvailable = $allocated + $previousExcess;
        $remaining = $totalAvailable - $spent;

        $usedExcess = false;
        $isDeficit = false;
        $coveredByExcess = 0;

        if ($remaining < 0) {
            $isDeficit = true;
            $displayRemaining = $remaining;
        } elseif ($spent > $allocated) {
            $usedExcess = true;
            $coveredByExcess = $spent - $allocated;
            $displayRemaining = 0.00;
        } else {
            $displayRemaining = $allocated - $spent;
        }

        $row['remaining_amount'] = $displayRemaining;
        $row['used_excess'] = $usedExcess;
        $row['is_deficit'] = $isDeficit;
        $row['excess_available'] = $previousExcess;
        $row['covered_by_excess'] = $coveredByExcess;

        $allocationUtilization[] = $row;
    }

    $totalMonthlyReceipts = array_sum(array_map(
        static fn($row) => (float)$row['amount'],
        $monthlyReceipts
    ));

    $totalMonthlyAllocated = array_sum(array_map(
        static fn($row) => (float)$row['amount'],
        $monthlyAllocations
    ));

    $totalExpenditure = array_sum(array_map(
        static fn($row) => (float)$row['amount'],
        $expenditureDetails
    ));

    $monthlyLinkedExpenditure = array_sum(array_map(
        static fn($row) => $row['monthly_allocation_id']
            ? (float)$row['amount']
            : 0,
        $expenditureDetails
    ));

    $legacyExpenditure =
        $totalExpenditure - $monthlyLinkedExpenditure;

    $receiptsForPeriod = array_filter(
        $receiptBalances,
        static function ($row) use ($month, $year) {
            return (int)date('n', strtotime($row['receipt_date'])) === $month
                && (int)date('Y', strtotime($row['receipt_date'])) === $year;
        }
    );

    $outstandingUnallocated = array_sum(array_map(
        static fn($row) => (float)$row['unallocated_amount'],
        $receiptsForPeriod
    ));

    $remainingAllocated = array_sum(array_map(
        static fn($row) => (float)$row['remaining_amount'],
        $allocationUtilization
    ));

    echo json_encode([
        'success' => true,
        'month' => $month,
        'year' => $year,
        'annualIncome' => $annualIncome,
        'annualRevenues' => $annualRevenues,
        'monthlyReceipts' => $monthlyReceipts,
        'monthlyAllocations' => $monthlyAllocations,
        'receiptBalances' => $receiptBalances,
        'expenditureBreakdown' => $expenditureBreakdown,
        'expenditureDetails' => $expenditureDetails,
        'allocationUtilization' => $allocationUtilization,
        'totalMonthlyReceipts' => $totalMonthlyReceipts,
        'totalMonthlyAllocated' => $totalMonthlyAllocated,
        'outstandingUnallocated' => $outstandingUnallocated,
        'totalExpenditure' => $totalExpenditure,
        'monthlyLinkedExpenditure' => $monthlyLinkedExpenditure,
        'legacyExpenditure' => $legacyExpenditure,
        'remainingAllocated' => $remainingAllocated,
        'totalRevenue' => $totalMonthlyReceipts,
        'netIncome' => $totalMonthlyReceipts - $totalExpenditure
    ]);

} catch (InvalidArgumentException $e) {
    http_response_code(400);

    echo json_encode([
        'success' => false,
        'message' => $e->getMessage()
    ]);

} catch (Exception $e) {
    error_log("Financial report error: " . $e->getMessage());

    http_response_code(500);

    echo json_encode([
        'success' => false,
        'message' => 'Unable to generate report.'
    ]);
}