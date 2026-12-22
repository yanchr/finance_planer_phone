import type { CurrencyCode } from '../types'

export interface CurrencyOption {
  code: CurrencyCode
  label: string
  symbol: string
}

/** CHF default, EUR second, then alphabetical */
export const CURRENCIES: CurrencyOption[] = [
  { code: 'CHF', label: 'Swiss Franc', symbol: 'CHF' },
  { code: 'EUR', label: 'Euro', symbol: '€' },
  { code: 'AUD', label: 'Australian Dollar', symbol: 'A$' },
  { code: 'CAD', label: 'Canadian Dollar', symbol: 'C$' },
  { code: 'GBP', label: 'British Pound', symbol: '£' },
  { code: 'JPY', label: 'Japanese Yen', symbol: '¥' },
  { code: 'USD', label: 'US Dollar', symbol: '$' },
]

export function getCurrency(code: CurrencyCode): CurrencyOption {
  return CURRENCIES.find((c) => c.code === code) ?? CURRENCIES[0]
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  compact = false,
): string {
  const digits = currency === 'JPY' || compact ? 0 : 2
  return new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount)
}

export function formatCHF(amount: number, compact = false): string {
  return formatMoney(amount, 'CHF', compact)
}

/** 1 CHF = rates[currency]. Missing rates leave the CHF amount unchanged. */
export function fromCHF(
  amountCHF: number,
  base: CurrencyCode,
  rates: Record<string, number>,
): number {
  if (base === 'CHF') return amountCHF
  const rate = rates[base]
  if (!rate || rate <= 0) return amountCHF
  return amountCHF * rate
}

export function formatInBase(
  amountCHF: number,
  base: CurrencyCode,
  rates: Record<string, number>,
  compact = false,
): string {
  const canConvert = base === 'CHF' || (rates[base] ?? 0) > 0
  const currency = canConvert ? base : 'CHF'
  const amount = canConvert ? fromCHF(amountCHF, base, rates) : amountCHF
  return formatMoney(amount, currency, compact)
}

export function roundAmount(amount: number, currency: CurrencyCode): number {
  if (currency === 'JPY') return Math.round(amount)
  return Math.round(amount * 100) / 100
}

export function formatAmount(amount: number, currency: CurrencyCode): string {
  return new Intl.NumberFormat('de-CH', {
    style: 'currency',
    currency,
    minimumFractionDigits: currency === 'JPY' ? 0 : 2,
    maximumFractionDigits: currency === 'JPY' ? 0 : 2,
  }).format(amount)
}

/**
 * Convert amount in `from` currency to CHF.
 * `rates` are relative to CHF base: 1 CHF = rates[currency] units of that currency.
 * So amountInCHF = amount / rates[from] when from !== CHF.
 */
export function toCHF(
  amount: number,
  from: CurrencyCode,
  rates: Record<string, number>,
): { amountInCHF: number; exchangeRateUsed: number } {
  if (from === 'CHF') {
    return { amountInCHF: amount, exchangeRateUsed: 1 }
  }
  const rate = rates[from]
  if (!rate || rate <= 0) {
    throw new Error(`Missing exchange rate for ${from}`)
  }
  return {
    amountInCHF: amount / rate,
    exchangeRateUsed: rate,
  }
}
