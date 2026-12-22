import { useCallback } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { formatInBase } from '../lib/currency'
import type { CurrencyCode } from '../types'
import { useExchangeRates } from './useExchangeRates'

export function useDisplayMoney() {
  const settings = useLiveQuery(() => db.settings.get('settings'), [])
  const exchange = useExchangeRates()
  const base: CurrencyCode = settings?.baseCurrency ?? 'CHF'

  const money = useCallback(
    (amountCHF: number, compact = false) =>
      formatInBase(amountCHF, base, exchange.rates, compact),
    [base, exchange.rates],
  )

  return { settings, base, money, ...exchange }
}
