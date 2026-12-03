<?php

session_start();

require_once '../../header.php';
require_once '../../classes/audit.php';
require_once '../../helpers/input_validation.php';

if (!isset($_SESSION['uid'])) {
    http_response_code(401);

    echo json_encode([
        'status' => 'error',
        'message' => 'Authentication required.'
    ]);

    exit();
}

try {
    if ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $conditions = [];
        $parameters = [];

        if (
            isset($_GET['receipt_id']) &&
            $_GET['receipt_id'] !== ''
        ) {
            if (!InputValidation::isValidId($_GET['receipt_id'])) {
                throw new InvalidArgumentException(
                    'Invalid receipt ID.'
                );
            }

            $conditions[] = 'a.revenue_id = :receipt_id';

            $parameters['receipt_id'] =
                (int)$_GET['receipt_id'];
        }

        if (
            isset($_GET['subcategory_id']) &&
            $_GET['subcategory_id'] !== ''
        ) {
            if (!InputValidation::isValidId($_GET['subcategory_id'])) {
                throw new InvalidArgumentException(
                    'Invalid budget item ID.'
                );
            }

            $conditions[] = 'a.subcategory_id = :subcategory_id';

            $parameters['subcategory_id'] =
                (int)$_GET['subcategory_id'];
        }

        $receipts = $pdo->query("
            SELECT
                r.id,
                r.receipt_date,
                r.amount,
                r.source,
                COALESCE(SUM(a.amount), 0) AS allocated_amount,
                GREATEST(
                    0.00,
                    r.amount - COALESCE(SUM(a.amount), 0)
                ) AS remaining_amount
            FROM revenues r
            LEFT JOIN monthly_subcategory_allocations a
                ON a.revenue_id = r.id
            WHERE r.record_type = 'monthly_receipt'
                AND r.status = 'verified'
            GROUP BY
                r.id,
                r.receipt_date,
                r.amount,
                r.source
            ORDER BY r.receipt_date DESC, r.id DESC
        ")->fetchAll(PDO::FETCH_ASSOC);

        $where = $conditions
            ? 'WHERE ' . implode(' AND ', $conditions)
            : '';

        $history = $pdo->prepare("
            SELECT
                a.id,
                a.revenue_id,
                a.subcategory_id,
                a.amount,
                a.allocation_date,
                a.created_by,
                a.created_at,
                r.receipt_date,
                r.source AS receipt_source,
                s.name AS subcategory_name,
                s.category_id,
                s.is_active,
                c.name AS category_name,
                u.username AS created_by_username,
                COALESCE(SUM(e.amount), 0) AS expenditure_amount,
                GREATEST(
                    0.00,
                    a.amount - COALESCE(SUM(e.amount), 0)
                ) AS remaining_amount,
                (
                    YEAR(a.allocation_date) < YEAR(CURDATE())
                ) AS is_previous_year,
                (
                    YEAR(a.allocation_date) = YEAR(CURDATE())
                ) AS is_spendable,
                (
                    DATE_ADD(a.allocation_date, INTERVAL 1 MONTH) <= CURDATE()
                    AND a.amount - COALESCE(SUM(e.amount), 0) > 0
                ) AS unspent_warning
            FROM monthly_subcategory_allocations a
            JOIN revenues r
                ON r.id = a.revenue_id
                AND r.status = 'verified'
            JOIN budget_subcategories s
                ON s.id = a.subcategory_id
            JOIN budget_categories c
                ON c.id = s.category_id
            LEFT JOIN users u
                ON u.id = a.created_by
            LEFT JOIN expenditures e
                ON e.monthly_allocation_id = a.id
                AND e.status = 'verified'
            {$where}
            GROUP BY
                a.id,
                a.revenue_id,
                a.subcategory_id,
                a.amount,
                a.allocation_date,
                a.created_by,
                a.created_at,
                r.receipt_date,
                r.source,
                s.name,
                s.category_id,
                s.is_active,
                c.name,
                u.username
            ORDER BY
                a.allocation_date DESC,
                a.id DESC
        ");

        $history->execute($parameters);

        $historyRows = $history->fetchAll(PDO::FETCH_ASSOC);

        foreach ($historyRows as &$row) {
            $row['is_previous_year'] =
                (bool)$row['is_previous_year'];

            $row['is_spendable'] =
                (bool)$row['is_spendable'];

            $row['unspent_warning'] =
                (bool)$row['unspent_warning'];
        }

        unset($row);

        echo json_encode([
            'status' => 'success',
            'receipts' => $receipts,
            'history' => $historyRows
        ]);

        exit();
    }

    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        http_response_code(405);

        echo json_encode([
            'status' => 'error',
            'message' => 'Invalid request method.'
        ]);

        exit();
    }

    $allowed_roles = [
        'treasurer',
        'sk_chairman'
    ];

    if (
        !in_array(
            strtolower((string)($_SESSION['role'] ?? '')),
            $allowed_roles,
            true
        )
    ) {
        throw new InvalidArgumentException(
            'Only authorized personnel can record monthly allocations.'
        );
    }

    $data = json_decode(
        file_get_contents('php://input'),
        true
    );

    if (
        json_last_error() !== JSON_ERROR_NONE ||
        !is_array($data)
    ) {
        throw new InvalidArgumentException(
            'Invalid request data.'
        );
    }

    $itemType = $data['item_type'] ?? 'existing';

    if (!in_array($itemType, ['existing', 'new'], true)) {
        throw new InvalidArgumentException(
            'Invalid budget item type.'
        );
    }

    if (!InputValidation::isValidId($data['revenue_id'] ?? null)) {
        throw new InvalidArgumentException(
            'Please select a valid monthly receipt.'
        );
    }

    if (!InputValidation::isValidMoney($data['amount'] ?? null)) {
        throw new InvalidArgumentException(
            'Please enter a valid positive allocation amount.'
        );
    }

    $revenueId = (int)$data['revenue_id'];

    $subcategoryId = 0;
    $categoryId = 0;
    $itemName = '';

    $amount = round(
        (float)$data['amount'],
        2
    );

    if ($itemType === 'existing') {
        if (!InputValidation::isValidId($data['subcategory_id'] ?? null)) {
            throw new InvalidArgumentException(
                'An existing budget item is required.'
            );
        }

        $subcategoryId = (int)$data['subcategory_id'];
    }

    if ($itemType === 'new') {
        if (!InputValidation::isValidId($data['category_id'] ?? null)) {
            throw new InvalidArgumentException(
                'Please select a valid parent category.'
            );
        }

        if (!InputValidation::isValidFinancialText($data['name'] ?? null, 120)) {
            throw new InvalidArgumentException(
                'Please enter a valid budget item name containing 1-120 characters.'
            );
        }

        $categoryId = (int)$data['category_id'];
        $itemName = trim($data['name']);
    }

    $manilaTimezone = new DateTimeZone('Asia/Manila');

    $today = (new DateTimeImmutable(
        'now',
        $manilaTimezone
    ))->format('Y-m-d');

    $allocationDate = $data['allocation_date'] ?? $today;

    if (
        !is_string($allocationDate) ||
        !preg_match('/\A\d{4}-\d{2}-\d{2}\z/', $allocationDate)
    ) {
        throw new InvalidArgumentException(
            'Please enter a valid allocation date.'
        );
    }

    $parsedDate = DateTimeImmutable::createFromFormat(
        '!Y-m-d',
        $allocationDate,
        $manilaTimezone
    );

    if (
        !$parsedDate ||
        $parsedDate->format('Y-m-d') !== $allocationDate
    ) {
        throw new InvalidArgumentException(
            'Please enter a valid allocation date.'
        );
    }

    if ($allocationDate < $today) {
        throw new InvalidArgumentException(
            'The allocation date cannot be earlier than today.'
        );
    }

    $pdo->beginTransaction();

    $receipt = $pdo->prepare("
        SELECT id, amount
        FROM revenues
        WHERE id = :id
            AND record_type = 'monthly_receipt'
            AND status = 'verified'
        FOR UPDATE
    ");

    $receipt->execute([
        'id' => $revenueId
    ]);

    $receiptRow = $receipt->fetch(PDO::FETCH_ASSOC);

    if (!$receiptRow) {
        throw new InvalidArgumentException(
            'The selected receipt is not a valid monthly receipt.'
        );
    }

    if ($itemType === 'existing') {
        $subcategory = $pdo->prepare('
            SELECT id, name
            FROM budget_subcategories
            WHERE id = :id
                AND is_active = 1
        ');

        $subcategory->execute([
            'id' => $subcategoryId
        ]);

        if (!$subcategory->fetch(PDO::FETCH_ASSOC)) {
            throw new InvalidArgumentException(
                'The selected budget item does not exist or is archived.'
            );
        }

    } else {
        $category = $pdo->prepare('
            SELECT id
            FROM budget_categories
            WHERE id = :id
        ');

        $category->execute([
            'id' => $categoryId
        ]);

        if (!$category->fetchColumn()) {
            throw new InvalidArgumentException(
                'The selected parent category does not exist.'
            );
        }

        $duplicate = $pdo->prepare('
            SELECT id
            FROM budget_subcategories
            WHERE category_id = :category_id
                AND LOWER(name) = LOWER(:name)
        ');

        $duplicate->execute([
            'category_id' => $categoryId,
            'name' => $itemName
        ]);

        $subcategoryId = (int)$duplicate->fetchColumn();

        if ($subcategoryId) {
            $checkActive = $pdo->prepare('
                SELECT is_active
                FROM budget_subcategories
                WHERE id = :id
            ');

            $checkActive->execute([
                'id' => $subcategoryId
            ]);

            if ((int)$checkActive->fetchColumn() === 0) {
                $reactivate = $pdo->prepare('
                    UPDATE budget_subcategories
                    SET is_active = 1
                    WHERE id = :id
                ');

                $reactivate->execute([
                    'id' => $subcategoryId
                ]);
            }

        } else {
            $createItem = $pdo->prepare('
                INSERT INTO budget_subcategories (
                    category_id,
                    name,
                    allocated_amount,
                    spent_amount,
                    is_active
                )
                VALUES (
                    :category_id,
                    :name,
                    0,
                    0,
                    1
                )
            ');

            $createItem->execute([
                'category_id' => $categoryId,
                'name' => $itemName
            ]);

            $subcategoryId = (int)$pdo->lastInsertId();
        }
    }

    $allocated = $pdo->prepare("
        SELECT COALESCE(SUM(amount), 0)
        FROM monthly_subcategory_allocations
        WHERE revenue_id = :revenue_id
    ");

    $allocated->execute([
        'revenue_id' => $revenueId
    ]);

    $remaining = round(
        (float)$receiptRow['amount'] -
        (float)$allocated->fetchColumn(),
        2
    );

    if ($amount > $remaining + 0.005) {
        throw new InvalidArgumentException(
            'The allocation exceeds the remaining receipt balance.'
        );
    }

    if ($itemType === 'existing') {
        $subQuery = $pdo->prepare('
            SELECT category_id
            FROM budget_subcategories
            WHERE id = :id
        ');

        $subQuery->execute([
            'id' => $subcategoryId
        ]);

        $categoryId = (int)$subQuery->fetchColumn();
    }

    $catLimitCheck = $pdo->prepare("
        SELECT
            c.name,
            c.allocated_amount,
            COALESCE(SUM(msa.amount), 0) AS total_category_allocated
        FROM budget_categories c
        LEFT JOIN budget_subcategories bs
            ON bs.category_id = c.id
        LEFT JOIN monthly_subcategory_allocations msa
            ON msa.subcategory_id = bs.id
        WHERE c.id = :category_id
        GROUP BY
            c.id,
            c.name,
            c.allocated_amount
        FOR UPDATE
    ");

    $catLimitCheck->execute([
        'category_id' => $categoryId
    ]);

    $catLimitRow = $catLimitCheck->fetch(PDO::FETCH_ASSOC);

    if (
        $catLimitRow &&
        in_array(
            strtoupper($catLimitRow['name']),
            ['SK', 'BCPC', 'PSA'],
            true
        )
    ) {
        $annualCategoryBudget =
            (float)$catLimitRow['allocated_amount'];

        $alreadyAllocated =
            (float)$catLimitRow['total_category_allocated'];

        if (
            $alreadyAllocated + $amount >
            $annualCategoryBudget + 0.005
        ) {
            throw new InvalidArgumentException(
                sprintf(
                    'The allocation exceeds the statutory annual budget limit for %s',
                    $catLimitRow['name']
                )
            );
        }
    }

    $insert = $pdo->prepare("
        SELECT id, amount, allocation_date
        FROM monthly_subcategory_allocations
        WHERE revenue_id = :revenue_id
            AND subcategory_id = :subcategory_id
    ");

    $insert->execute([
        'revenue_id' => $revenueId,
        'subcategory_id' => $subcategoryId
    ]);

    $existingAlloc = $insert->fetch(PDO::FETCH_ASSOC);

    if ($existingAlloc) {
        if (
            (string)$existingAlloc['allocation_date'] !==
            $allocationDate
        ) {
            throw new InvalidArgumentException(
                'An allocation already exists for this receipt and budget item on a different date. Changing its date is not allowed.'
            );
        }

        $updateAlloc = $pdo->prepare("
            UPDATE monthly_subcategory_allocations
            SET amount = amount + :amount
            WHERE id = :id
        ");

        $updateAlloc->execute([
            'amount' => $amount,
            'id' => $existingAlloc['id']
        ]);

        $allocationId = (int)$existingAlloc['id'];

    } else {
        $insert = $pdo->prepare("
            INSERT INTO monthly_subcategory_allocations (
                revenue_id,
                subcategory_id,
                amount,
                allocation_date,
                created_by
            )
            VALUES (
                :revenue_id,
                :subcategory_id,
                :amount,
                :allocation_date,
                :created_by
            )
        ");

        $insert->execute([
            'revenue_id' => $revenueId,
            'subcategory_id' => $subcategoryId,
            'amount' => $amount,
            'allocation_date' => $allocationDate,
            'created_by' => $_SESSION['uid']
        ]);

        $allocationId = (int)$pdo->lastInsertId();
    }

    $revSrcStmt = $pdo->prepare("
        SELECT source
        FROM revenues
        WHERE id = :id
    ");

    $revSrcStmt->execute([
        'id' => $revenueId
    ]);

    $receiptSource =
        $revSrcStmt->fetchColumn() ?: ('#' . $revenueId);

    $subNameStmt = $pdo->prepare("
        SELECT name
        FROM budget_subcategories
        WHERE id = :id
    ");

    $subNameStmt->execute([
        'id' => $subcategoryId
    ]);

    $subName =
        $subNameStmt->fetchColumn() ?: ('#' . $subcategoryId);

    $audit = new Audit($pdo);

    $audit->log(
        'Record Monthly Allocation',
        'Allocated ₱' .
        number_format($amount, 2) .
        ' from monthly receipt "' .
        $receiptSource .
        '" to budget item "' .
        $subName .
        '"'
    );

    $pdo->commit();

    echo json_encode([
        'status' => 'success',
        'id' => $allocationId
    ]);

} catch (InvalidArgumentException $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }

    http_response_code(400);

    echo json_encode([
        'status' => 'error',
        'message' => $e->getMessage()
    ]);

} catch (Throwable $e) {
    if ($pdo->inTransaction()) {
        $pdo->rollBack();
    }

    error_log(
        'Monthly allocation error: ' . $e->getMessage()
    );

    http_response_code(500);

    echo json_encode([
        'status' => 'error',
        'message' => 'Unable to process monthly allocation. Please try again.'
    ]);
}