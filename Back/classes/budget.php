<?php
class Budget
{
    public static function income(PDO $database, $year = null): array
    {
        $year = $year ?? (int)date('Y'); 

        $stmt = $database->prepare("
            SELECT COALESCE(SUM(nta), 0) AS nta,
                COALESCE(SUM(local_income), 0) AS local_income,
                COALESCE(SUM(amount), 0) AS total_annual_income
            FROM revenues
            WHERE record_type = 'annual_budget' AND status = 'verified'
            AND YEAR(created_at) = :year
        ");
        $stmt->execute(['year' => $year]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);

        $nta = round((float)$row['nta'], 2);
        $localIncome = round((float)$row['local_income'], 2);
        $totalAnnualIncome = round((float)$row['total_annual_income'], 2);

        return [
            'nta' => $nta,
            'local_income' => $localIncome,
            'total_annual_income' => $totalAnnualIncome,
        ];
    }

    public static function predefinedAllocations(array $income): array
    {
        $total = (float)$income['total_annual_income'];

        // Strict statutory fixed rules
        $allocations = [
            'SK' => round($total * 0.10, 2),
            'BCPC' => round($total * 0.01, 2),
        ];
        
        return $allocations;
    }

    public static function refreshAllocations(PDO $database, $year = null): array
    {
        $year = $year ?? (int)date('Y');
        $income = self::income($database, $year);
        $total = (float)$income['total_annual_income'];

        // 1. Enforce fixed statutory rules for SK (10%) and BCPC (1%)[cite: 1]
        $skStmt = $database->prepare('
            UPDATE budget_categories 
            SET allocated_amount = :amount 
            WHERE name = "SK" AND is_custom = 0
        ');
        if ($skStmt) {
            $skStmt->execute(['amount' => round($total * 0.10, 2)]);
        }

        $bcpcStmt = $database->prepare('
            UPDATE budget_categories 
            SET allocated_amount = :amount 
            WHERE name = "BCPC" AND is_custom = 0
        ');
        if ($bcpcStmt) {
            $bcpcStmt->execute(['amount' => round($total * 0.01, 2)]);
        }

        // 2. Dynamically calculate each subcategory's allocated amount from monthly_subcategory_allocations for this fiscal year
        $syncSubcategoryAllocated = $database->prepare('
            UPDATE budget_subcategories s
            SET s.allocated_amount = COALESCE((
                SELECT SUM(a.amount)
                FROM monthly_subcategory_allocations a
                JOIN revenues r ON r.id = a.revenue_id
                WHERE a.subcategory_id = s.id
                  AND r.status = "verified"
                  AND YEAR(a.allocation_date) = :year
            ), 0)
        ');
        if ($syncSubcategoryAllocated) {
            $syncSubcategoryAllocated->execute(['year' => $year]);
        }

        // 3. Dynamically calculate parent category allocations by summing their subcategories (excluding SK and BCPC)
        $syncCategoryAllocated = $database->prepare('
            UPDATE budget_categories c
            SET c.allocated_amount = COALESCE((
                SELECT SUM(s.allocated_amount)
                FROM budget_subcategories s
                WHERE s.category_id = c.id
                  AND s.is_active = 1
            ), c.allocated_amount)
            WHERE c.name NOT IN ("SK", "BCPC")
        ');
        if ($syncCategoryAllocated) {
            $syncCategoryAllocated->execute();
        }

        // 4. Enforce PSA (PS) maximum cap at 55% of total annual income[cite: 1]
        $psCheck = $database->prepare('SELECT allocated_amount FROM budget_categories WHERE name = "PSA"');
        if ($psCheck) {
            $psCheck->execute();
            $psAllocated = (float)$psCheck->fetchColumn();
            $maxPsAllowed = round($total * 0.55, 2);

            if ($psAllocated > $maxPsAllowed) {
                $psUpdate = $database->prepare('UPDATE budget_categories SET allocated_amount = :max WHERE name = "PSA"');
                if ($psUpdate) {
                    $psUpdate->execute(['max' => $maxPsAllowed]);
                }
            }
        }

        // 5. Sync category spent amounts for the fiscal year
        $catSpent = $database->prepare('
            UPDATE budget_categories c
            SET c.spent_amount = COALESCE((
                SELECT SUM(e.amount)
                FROM expenditures e
                WHERE e.category_id = c.id
                  AND e.status = "verified"
                  AND YEAR(e.created_at) = :year
            ), 0)
        ');
        if ($catSpent) {
            $catSpent->execute(['year' => $year]);
        }

        // 6. Sync subcategory spent amounts for the fiscal year
        $subSpent = $database->prepare('
            UPDATE budget_subcategories s
            SET s.spent_amount = COALESCE((
                SELECT SUM(e.amount)
                FROM expenditures e
                WHERE e.subcategory_id = s.id
                  AND e.status = "verified"
                  AND YEAR(e.created_at) = :year
            ), 0)
        ');
        if ($subSpent) {
            $subSpent->execute(['year' => $year]);
        }

        return $income;
    }
}