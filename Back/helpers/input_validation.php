<?php

class InputValidation
{
    public static function isValidName($value): bool
    {
        if (!is_string($value)) {
            return false;
        }

        $value = trim($value);

        if (!preg_match('/\A.{1,100}\z/u', $value)) {
            return false;
        }

        return preg_match(
            '/\A\p{L}[\p{L}\p{M}]*(?:(?: +|[\'’-]|\.[ ]*)\p{L}[\p{L}\p{M}]*)*\.?\z/u',
            $value
        ) === 1;
    }

    public static function isValidEmail($value): bool
    {
        if (!is_string($value)) {
            return false;
        }

        $value = trim($value);

        return strlen($value) <= 254 &&
            filter_var($value, FILTER_VALIDATE_EMAIL) !== false;
    }

    public static function isValidUsername($value): bool
    {
        if (!is_string($value)) {
            return false;
        }

        return preg_match(
            '/\A(?!\.)(?!.*\.\.)[a-z0-9.]{6,30}\z/i',
            $value
        ) === 1;
    }

    public static function isValidPassword($value): bool
    {
        if (!is_string($value)) {
            return false;
        }

        return preg_match(
            '/\A(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d!@#$%^&*]{6,12}\z/',
            $value
        ) === 1;
    }

    public static function isValidFinancialText(
        $value,
        int $maxLength = 255
    ): bool {
        if (!is_string($value)) {
            return false;
        }

        $value = trim($value);

        if ($maxLength < 1 || $maxLength > 255) {
            return false;
        }

        if (!preg_match(
            '/\A.{1,' . $maxLength . '}\z/u',
            $value
        )) {
            return false;
        }

        if (!preg_match('/[\p{L}\p{N}]/u', $value)) {
            return false;
        }

        return preg_match(
            '/\A[\p{L}\p{M}\p{N} .,\'’"()&\/+#%:₱–—-]+\z/u',
            $value
        ) === 1;
    }

    public static function isValidMoney(
        $value,
        bool $allowZero = false,
        float $maximum = 9999999999.99
    ): bool {
        if (
            !is_string($value) &&
            !is_int($value) &&
            !is_float($value)
        ) {
            return false;
        }

        if (
            is_string($value) &&
            !preg_match('/\A\d+(?:\.\d+)?\z/', trim($value))
        ) {
            return false;
        }

        if (!is_numeric($value)) {
            return false;
        }

        $number = (float)$value;

        if (
            !is_finite($number) ||
            $number < 0 ||
            $number > $maximum
        ) {
            return false;
        }

        return $allowZero || round($number, 2) > 0;
    }

    public static function isValidId($value): bool
    {
        if (!is_string($value) && !is_int($value)) {
            return false;
        }

        return filter_var(
            $value,
            FILTER_VALIDATE_INT,
            ['options' => ['min_range' => 1]]
        ) !== false;
    }
}