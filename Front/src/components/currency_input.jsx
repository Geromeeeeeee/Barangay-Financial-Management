import { useEffect, useRef, useState } from 'react'
import '../styles/currency_input.css'

export default function CurrencyInput({
    name = 'amount',
    value,
    onChange,
    min = 0.01,
    max,
    required = true,
    disabled = false
}) {
    const [isFocused, setIsFocused] = useState(false)
    const inputRef = useRef(null)
    const rawValue = String(value ?? '')

    const formatAmount = (amount) => {
        if (amount === '') return ''

        const [integer, decimal] = amount.split('.')

        const formattedInteger = integer.replace(
            /\B(?=(\d{3})+(?!\d))/g,
            ','
        )

        if (isFocused) {
            return decimal !== undefined
                ? `${formattedInteger}.${decimal}`
                : formattedInteger
        }

        return `${formattedInteger}.${(decimal || '').padEnd(2, '0')}`
    }

    const handleChange = (event) => {
        let nextValue = event.target.value.replace(/[₱,\s]/g, '')

        if (nextValue.startsWith('.')) {
            nextValue = `0${nextValue}`
        }

        if (/^\d*(\.\d{0,2})?$/.test(nextValue)) {
            onChange(nextValue)
        }
    }

    useEffect(() => {
        const input = inputRef.current

        if (!input) return

        const numericAmount = Number(rawValue)
        let message = ''

        if (rawValue !== '') {
            if (!Number.isFinite(numericAmount)) {
                message = 'Please enter a valid amount.'
            } else if (numericAmount < min) {
                message = `The minimum amount is ₱${Number(min).toLocaleString('en-PH', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                })}.`
            } else if (
                max !== undefined &&
                max !== null &&
                numericAmount > Number(max)
            ) {
                message = `The amount cannot exceed ₱${Number(max).toLocaleString('en-PH', {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2
                })}.`
            }
        }

        input.setCustomValidity(message)
    }, [rawValue, min, max])

    return (
        <div className="currency-input-wrapper">
            <span className="currency-symbol" aria-hidden="true">
                ₱
            </span>

            <input
                ref={inputRef}
                type="text"
                inputMode="decimal"
                value={formatAmount(rawValue)}
                onChange={handleChange}
                onFocus={() => setIsFocused(true)}
                onBlur={() => setIsFocused(false)}
                placeholder="0.00"
                autoComplete="off"
                required={required}
                disabled={disabled}
            />

            <input
                type="hidden"
                name={name}
                value={rawValue}
                disabled={disabled}
            />
        </div>
    )
}