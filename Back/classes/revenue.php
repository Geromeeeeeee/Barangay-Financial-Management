<?php

require_once __DIR__ . '/budget.php';
require_once __DIR__ . '/../helpers/input_validation.php';

class Revenue
{
    private PDO $database;

    public function __construct(PDO $pdo)
    {
        $this->database = $pdo;
    }

    public function record_revenue(
        $nta,
        $local_income,
        $source,
        $created_by = null,
        $request_key = null,
        $attachment_path = null,
        $attachment_name = null,
        $attachment_mime = null,
        $attachment_size = null,
        $amount = null,
        $particular = 'Others',
        $record_type = 'annual_budget',
        $receipt_date = null,
        $manageTransaction = true,
        $status = 'verified'
    ) {
        try {
            if (!InputValidation::isValidFinancialText($source, 100)) {
                throw new InvalidArgumentException(
                    'Please enter a valid revenue source containing 1-100 characters.'
                );
            }

            if (!InputValidation::isValidFinancialText($particular, 30)) {
                throw new InvalidArgumentException(
                    'Invalid revenue particular.'
                );
            }

            if (!InputValidation::isValidMoney($nta ?? 0, true)) {
                throw new InvalidArgumentException(
                    'Invalid NTA amount.'
                );
            }

            if (!InputValidation::isValidMoney($local_income ?? 0, true)) {
                throw new InvalidArgumentException(
                    'Invalid local income amount.'
                );
            }

            if (
                $amount !== null &&
                !InputValidation::isValidMoney($amount)
            ) {
                throw new InvalidArgumentException(
                    'Please enter a valid positive revenue amount.'
                );
            }

            if (!in_array(
                $record_type,
                ['annual_budget', 'monthly_receipt'],
                true
            )) {
                throw new InvalidArgumentException(
                    'Invalid revenue record type.'
                );
            }

            if (!in_array(
                $status,
                ['verified', 'pending', 'rejected'],
                true
            )) {
                throw new InvalidArgumentException(
                    'Invalid revenue status.'
                );
            }

            $source = trim($source);
            $particular = trim($particular);

            $amount = $amount === null
                ? round((float)$nta + (float)$local_income, 2)
                : round((float)$amount, 2);

            if (!InputValidation::isValidMoney($amount)) {
                throw new InvalidArgumentException(
                    'Please enter a valid positive total revenue amount.'
                );
            }

            if ($manageTransaction) {
                $this->database->beginTransaction();
            }

            if ($request_key) {
                $existing = $this->database->prepare(
                    'SELECT id FROM revenues WHERE request_key = :request_key'
                );

                $existing->execute([
                    'request_key' => $request_key
                ]);

                $existing_id = $existing->fetchColumn();

                if ($existing_id) {
                    if ($manageTransaction) {
                        $this->database->commit();
                    }

                    return $existing_id;
                }
            }

            $stmtInsertRevenue = $this->database->prepare('
                INSERT INTO revenues (
                    amount,
                    nta,
                    local_income,
                    source,
                    particular,
                    created_by,
                    request_key,
                    attachment_path,
                    attachment_name,
                    attachment_mime,
                    attachment_size,
                    record_type,
                    receipt_date,
                    status
                )
                VALUES (
                    :amount,
                    :nta,
                    :local_income,
                    :source,
                    :particular,
                    :created_by,
                    :request_key,
                    :attachment_path,
                    :attachment_name,
                    :attachment_mime,
                    :attachment_size,
                    :record_type,
                    :receipt_date,
                    :status
                )
            ');

            $stmtInsertRevenue->execute([
                'amount' => $amount,
                'nta' => round((float)$nta, 2),
                'local_income' => round((float)$local_income, 2),
                'source' => $source,
                'particular' => $particular,
                'created_by' => $created_by,
                'request_key' => $request_key,
                'attachment_path' => $attachment_path,
                'attachment_name' => $attachment_name,
                'attachment_mime' => $attachment_mime,
                'attachment_size' => $attachment_size,
                'record_type' => $record_type,
                'receipt_date' => $receipt_date,
                'status' => $status
            ]);

            $newRevenueId = $this->database->lastInsertId();

            if (
                $record_type === 'annual_budget' &&
                $status === 'verified'
            ) {
                Budget::refreshAllocations($this->database);
            }

            if ($manageTransaction) {
                $this->database->commit();
            }

            return $newRevenueId;

        } catch (Throwable $e) {
            if (
                $manageTransaction &&
                $this->database->inTransaction()
            ) {
                $this->database->rollBack();
            }

            throw $e;
        }
    }

    public function get_revenue(array $filters = [])
    {
        $conditions = [];
        $parameters = [];

        if (
            isset($filters['month']) &&
            $filters['month'] !== null &&
            $filters['month'] !== ''
        ) {
            $conditions[] = "
                MONTH(
                    CASE
                        WHEN r.record_type = 'monthly_receipt'
                        THEN r.receipt_date
                        ELSE r.created_at
                    END
                ) = :month
            ";

            $parameters['month'] = $filters['month'];
        }

        if (
            isset($filters['year']) &&
            $filters['year'] !== null &&
            $filters['year'] !== ''
        ) {
            $conditions[] = "
                YEAR(
                    CASE
                        WHEN r.record_type = 'monthly_receipt'
                        THEN r.receipt_date
                        ELSE r.created_at
                    END
                ) = :year
            ";

            $parameters['year'] = $filters['year'];
        }

        $where = $conditions
            ? ' WHERE ' . implode(' AND ', $conditions)
            : '';

        $stmt = $this->database->prepare("
            SELECT
                r.*,
                u.role AS creator_role,
                COUNT(ra.id) AS attachment_count
            FROM revenues r
            LEFT JOIN users u
                ON r.created_by = u.id
            LEFT JOIN revenue_attachments ra
                ON r.id = ra.revenue_id
            {$where}
            GROUP BY r.id
            ORDER BY r.created_at DESC
        ");

        $stmt->execute($parameters);

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }
}