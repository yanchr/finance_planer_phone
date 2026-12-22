import { useEffect, useMemo, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, ChevronDown, Plus, Trash2 } from 'lucide-react'
import { db } from '../db'
import { useDisplayMoney } from '../hooks/useDisplayMoney'
import { useSortedCategories } from '../hooks/useSortedCategories'
import {
  calcSafeToSpendToday,
  calcSafeToSpendTomorrow,
  dailySpentInMonth,
  dailySpentToday,
  daysRemainingInMonth,
  monthKey,
  monthLabel,
  todayISO,
} from '../lib/calculations'
import { formatAmount, fromCHF, roundAmount, toCHF } from '../lib/currency'
import { createId } from '../lib/id'
import { getCategoryIcon } from '../lib/icons'
import type { Category, CurrencyCode, Transaction } from '../types'
import { AmountField, toggleAmountSign, isAmountNegative } from '../components/ui/AmountField'
import { Button } from '../components/ui/Button'
import { CategorySelect } from '../components/ui/CategorySelect'
import { CurrencySelect } from '../components/ui/CurrencySelect'
import { Field } from '../components/ui/Field'
import { OfflineBadge } from '../components/ui/OfflineBadge'

export function DashboardPage() {
  const categories = useSortedCategories()
  const { settings, base, rates, money, usingCached, fetchedAt } =
    useDisplayMoney()
  const transactions =
    useLiveQuery(() => db.transactions.orderBy('createdAt').reverse().toArray(), []) ??
    []

  const [amount, setAmount] = useState('')
  const [currency, setCurrency] = useState<CurrencyCode>('CHF')

  useEffect(() => {
    setCurrency(base)
  }, [base])
  const [categoryId, setCategoryId] = useState('')
  const [date, setDate] = useState(todayISO())
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const activeCategory = categoryId || categories[0]?.id || ''

  const today = todayISO()
  const thisMonth = monthKey(today)

  const spentToday = useMemo(
    () => dailySpentToday(transactions, today),
    [transactions, today],
  )
  const spentMonth = useMemo(
    () => dailySpentInMonth(transactions, thisMonth),
    [transactions, thisMonth],
  )
  const budget = settings?.monthlyBudgetCHF ?? 3000
  const daysLeft = daysRemainingInMonth()
  const safeToSpend = calcSafeToSpendToday(budget, spentMonth, spentToday)
  const safeTomorrow = calcSafeToSpendTomorrow(budget, spentMonth, spentToday)
  const withinBudget = safeToSpend >= 0

  const [viewMonth, setViewMonth] = useState(thisMonth)

  const viewableMonths = useMemo(() => {
    const keys = new Set<string>([thisMonth])
    for (const t of transactions) {
      if (t.type === 'daily') keys.add(monthKey(t.date))
    }
    return [...keys].sort().reverse()
  }, [transactions, thisMonth])

  const monthTx = useMemo(
    () =>
      transactions
        .filter((t) => t.type === 'daily' && monthKey(t.date) === viewMonth)
        .sort((a, b) => {
          if (a.date !== b.date) return b.date.localeCompare(a.date)
          return b.createdAt - a.createdAt
        }),
    [transactions, viewMonth],
  )

  const [listMode, setListMode] = useState<'normal' | 'select' | 'check'>('normal')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set())
  const checkMode = listMode === 'check'
  const selectMode = listMode === 'select'
  const selectedTotal = monthTx
    .filter((t) => selectedIds.has(t.id))
    .reduce((s, t) => s + t.amountInCHF, 0)
  const checkedTx = monthTx.filter((t) => checkedIds.has(t.id))
  const uncheckedTx = monthTx.filter((t) => !checkedIds.has(t.id))
  const checkedTotal = checkedTx.reduce((sum, t) => sum + t.amountInCHF, 0)
  const displayedTx = checkMode ? [...uncheckedTx, ...checkedTx] : monthTx

  function finishMode() {
    setListMode('normal')
    setSelectedIds(new Set())
  }

  function toggleChecked(id: string) {
    setCheckedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const num = parseFloat(amount.replace(',', '.'))
    if (!Number.isFinite(num) || num === 0) {
      setError('Enter a valid amount')
      return
    }
    if (!activeCategory) {
      setError('Pick a category')
      return
    }
    try {
      setSaving(true)
      const { amountInCHF, exchangeRateUsed } = toCHF(num, currency, rates)
      await db.transactions.add({
        id: createId(),
        amount: num,
        originalCurrency: currency,
        amountInCHF,
        exchangeRateUsed,
        categoryId: activeCategory,
        date,
        note: note.trim(),
        type: 'daily',
        createdAt: Date.now(),
      })
      setAmount('')
      setNote('')
      setDate(todayISO())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 pt-2">
      <header className="animate-fade-up flex items-start justify-between gap-3">
        <div>
          <p className="font-display text-3xl font-semibold tracking-tight text-ink">
            Y.C Financer
          </p>
          <p className="mt-0.5 text-sm text-ink-muted">Log today&apos;s spend</p>
        </div>
        <OfflineBadge usingCached={usingCached} fetchedAt={fetchedAt} />
      </header>

      <section
        className={`animate-fade-up stagger-1 relative overflow-hidden rounded-3xl p-5 ${
          withinBudget ? 'bg-pine text-white' : 'bg-coral text-white'
        }`}
      >
        <div className="pointer-events-none absolute -right-8 -top-8 size-36 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-10 left-10 size-28 rounded-full bg-black/10" />
        <p className="text-[12px] font-semibold tracking-wider uppercase opacity-80">
          Safe to spend today
        </p>
        <p className="font-display mt-1 text-4xl font-semibold tracking-tight">
          {money(safeToSpend)}
        </p>
        <p className="mt-1 text-sm opacity-80">
          {daysLeft} day{daysLeft === 1 ? '' : 's'} left in the month
        </p>
        <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-4">
          <div>
            <p className="opacity-70">Spent today</p>
            <p className="font-semibold">{money(spentToday)}</p>
          </div>
          <div>
            <p className="opacity-70">Tomorrow</p>
            <p className="font-semibold">
              {safeTomorrow === null ? '—' : money(safeTomorrow)}
            </p>
          </div>
          <div>
            <p className="opacity-70">Month so far</p>
            <p className="font-semibold">{money(spentMonth)}</p>
          </div>
          <div>
            <p className="opacity-70">Budget</p>
            <p className="font-semibold">{money(budget, true)}</p>
          </div>
        </div>
      </section>

      <form
        onSubmit={handleAdd}
        className="animate-fade-up stagger-2 space-y-3 rounded-3xl border border-line bg-surface-raised p-4 shadow-sm shadow-ink/5"
      >
        <div className="flex gap-2">
          <AmountField
            value={amount}
            onChange={setAmount}
            className="flex-1"
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold tracking-wide text-ink-muted uppercase">
              Currency
            </span>
            <CurrencySelect value={currency} onChange={setCurrency} />
          </label>
        </div>

        <div>
          <p className="mb-1.5 text-[12px] font-semibold tracking-wide text-ink-muted uppercase">
            Category
          </p>
          <CategorySelect
            categories={categories}
            value={activeCategory}
            onChange={setCategoryId}
          />
        </div>

        <div className="flex gap-2">
          <Field
            label="Date"
            type="date"
            value={date}
            onChange={setDate}
            className="flex-1"
          />
          <Field
            label="Name"
            type="text"
            placeholder="Optional"
            value={note}
            onChange={setNote}
            className="flex-[1.4]"
          />
        </div>

        {error && <p className="text-sm font-medium text-coral">{error}</p>}

        <Button type="submit" disabled={saving} className="w-full">
          <Plus className="size-5" />
          Add expense
        </Button>
      </form>

      <section className="animate-fade-up stagger-3">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <label className="relative flex items-center gap-1 text-[13px] font-semibold tracking-wide text-ink-muted uppercase">
            <span>
              {viewMonth === thisMonth ? 'This month' : monthLabel(viewMonth)}
            </span>
            <ChevronDown className="size-3.5" />
            <select
              value={viewMonth}
              onChange={(e) => {
                setViewMonth(e.target.value)
                setSelectedIds(new Set())
              }}
              aria-label="Choose month"
              className="absolute inset-0 cursor-pointer opacity-0"
            >
              {viewableMonths.map((m) => (
                <option key={m} value={m}>
                  {m === thisMonth ? 'This month' : monthLabel(m)}
                </option>
              ))}
            </select>
          </label>
          {monthTx.length > 0 && (
            <div className="flex items-center gap-1">
              {listMode === 'normal' ? (
                <>
                  <button
                    type="button"
                    onClick={() => setListMode('check')}
                    className="rounded-lg px-2 py-1 text-xs font-semibold text-pine active:bg-pine-soft"
                  >
                    Bank check
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setListMode('select')
                      setSelectedIds(new Set())
                    }}
                    className="rounded-lg px-2 py-1 text-xs font-semibold text-pine active:bg-pine-soft"
                  >
                    Select
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={finishMode}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-pine active:bg-pine-soft"
                >
                  Done
                </button>
              )}
            </div>
          )}
        </div>
        {monthTx.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line px-4 py-8 text-center text-sm text-ink-faint">
            {viewMonth === thisMonth
              ? 'No expenses yet — add your first one above.'
              : 'No expenses in this month.'}
          </p>
        ) : (
          <ul className="space-y-2">
            {displayedTx.map((tx) => (
              <MonthTransactionRow
                key={tx.id}
                transaction={tx}
                categories={categories}
                selectMode={selectMode}
                checkMode={checkMode}
                selected={checkMode ? checkedIds.has(tx.id) : selectedIds.has(tx.id)}
                onToggleSelect={() =>
                  checkMode ? toggleChecked(tx.id) : toggleSelected(tx.id)
                }
                base={base}
                rates={rates}
                money={money}
              />
            ))}
          </ul>
        )}

        {checkMode && (
          <div className="sticky bottom-24 z-10 mt-3 flex items-center justify-between gap-3 rounded-2xl bg-pine px-4 py-3 text-white shadow-lg shadow-pine/20">
            <div role="status" aria-live="polite" aria-atomic="true">
              <p className="text-xs opacity-80">
                {checkedTx.length} of {monthTx.length} checked
                {' · '}
                {uncheckedTx.length === 0
                  ? 'All expenses checked'
                  : `${uncheckedTx.length} remaining`}
              </p>
              <p className="font-display text-xl font-semibold">
                {money(checkedTotal)}
                <span className="ml-1.5 font-sans text-xs font-normal opacity-80">
                  checked
                </span>
              </p>
            </div>
            <div className="flex gap-2 text-xs font-semibold">
              <button
                type="button"
                disabled={checkedTx.length === 0}
                onClick={() =>
                  setCheckedIds((prev) => {
                    const next = new Set(prev)
                    for (const tx of monthTx) next.delete(tx.id)
                    return next
                  })
                }
                className="rounded-lg px-2 py-1.5 active:bg-white/10 disabled:opacity-40"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={finishMode}
                className="rounded-lg bg-white/15 px-3 py-1.5 active:bg-white/25"
              >
                Done
              </button>
            </div>
          </div>
        )}

        {selectMode && (
          <div className="sticky bottom-24 z-10 mt-3 flex items-center justify-between gap-3 rounded-2xl bg-ink px-4 py-3 text-white shadow-lg shadow-ink/20">
            <div>
              <p className="text-xs opacity-70">
                {selectedIds.size} selected
              </p>
              <p className="font-display text-xl font-semibold">
                {money(selectedTotal)}
              </p>
            </div>
            <div className="flex gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.size === monthTx.length
                      ? new Set()
                      : new Set(monthTx.map((t) => t.id)),
                  )
                }
                className="rounded-lg px-2 py-1.5 active:bg-white/10"
              >
                {selectedIds.size === monthTx.length ? 'None' : 'All'}
              </button>
              <button
                type="button"
                onClick={finishMode}
                className="rounded-lg bg-white/15 px-3 py-1.5 active:bg-white/25"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

function MonthTransactionRow({
  transaction,
  categories,
  selectMode,
  checkMode,
  selected,
  onToggleSelect,
  base,
  rates,
  money,
}: {
  transaction: Transaction
  categories: Category[]
  selectMode: boolean
  checkMode: boolean
  selected: boolean
  onToggleSelect: () => void
  base: CurrencyCode
  rates: Record<string, number>
  money: (amountCHF: number, compact?: boolean) => string
}) {
  const [editing, setEditing] = useState<'category' | 'note' | null>(null)
  const [noteValue, setNoteValue] = useState('')
  const noteRef = useRef<HTMLInputElement>(null)

  const cat = categories.find((c) => c.id === transaction.categoryId)
  const Icon = getCategoryIcon(cat?.icon ?? 'tag')

  useEffect(() => {
    if (editing === 'note') noteRef.current?.select()
  }, [editing])

  useEffect(() => {
    if (selectMode) setEditing(null)
  }, [selectMode])

  if (selectMode) {
    return (
      <li>
        <button
          type="button"
          aria-pressed={selected}
          onClick={onToggleSelect}
          className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine ${
            selected
              ? 'border-pine bg-pine-soft ring-1 ring-pine/25'
              : 'border-line bg-surface-raised active:bg-surface-sunken'
          }`}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-pine-soft text-pine">
            <Icon className="size-5" strokeWidth={1.75} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold text-ink">
              {transaction.note || (
                <span className="font-normal text-ink-faint">Untitled</span>
              )}
              <span className="ml-1.5 font-normal text-ink-faint">
                · {transaction.date.slice(8)}
              </span>
            </p>
            <p className="truncate text-xs text-ink-muted">
              {cat?.name ?? 'Unknown'}
              {' · '}
              {formatAmount(transaction.amount, transaction.originalCurrency)}
            </p>
          </div>
          <span className="font-display shrink-0 px-1 text-lg font-semibold text-ink">
            {money(transaction.amountInCHF)}
          </span>
          <span
            className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${
              selected ? 'border-pine bg-pine text-white' : 'border-line'
            }`}
          >
            {selected && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        </button>
      </li>
    )
  }

  function startNoteEdit() {
    setNoteValue(transaction.note)
    setEditing('note')
  }

  async function commitNote() {
    const next = noteValue.trim()
    if (next !== transaction.note) {
      await db.transactions.update(transaction.id, { note: next })
    }
    setEditing(null)
  }

  async function changeCategory(categoryId: string) {
    if (categoryId !== transaction.categoryId) {
      await db.transactions.update(transaction.id, { categoryId })
    }
    setEditing(null)
  }

  return (
    <li
      className={`relative rounded-2xl border border-line px-3 py-3 ${
        checkMode && selected ? 'bg-surface-sunken' : 'bg-surface-raised'
      }`}
    >
      {checkMode && (
        <button
          type="button"
          aria-label={`${selected ? 'Uncheck' : 'Check'} ${transaction.note || 'expense'} · ${transaction.date} · ${money(transaction.amountInCHF)}`}
          aria-pressed={selected}
          onClick={onToggleSelect}
          className="absolute inset-0 z-0 cursor-pointer rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pine"
        />
      )}
      <div
        className={`pointer-events-none relative flex items-center ${checkMode ? 'gap-2' : 'gap-3'}`}
      >
        <button
          type="button"
          aria-label="Change category"
          title="Tap to change category"
          onClick={() =>
            setEditing((e) => (e === 'category' ? null : 'category'))
          }
          className={`pointer-events-auto flex size-10 shrink-0 items-center justify-center rounded-xl text-pine transition ${
            editing === 'category'
              ? 'bg-pine text-white ring-2 ring-pine/20'
              : 'bg-pine-soft active:bg-pine/20'
          }`}
        >
          <Icon className="size-5" strokeWidth={1.75} />
        </button>

        <div className="min-w-0 flex-1">
          {editing === 'note' ? (
            <input
              ref={noteRef}
              type="text"
              value={noteValue}
              onChange={(e) => setNoteValue(e.target.value)}
              onBlur={() => void commitNote()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void commitNote()
                }
                if (e.key === 'Escape') setEditing(null)
              }}
              placeholder="Add a name"
              className="pointer-events-auto w-full min-w-0 rounded-xl border border-pine bg-white px-2 py-1.5 text-sm text-ink outline-none ring-2 ring-pine/20"
              aria-label="Edit name"
            />
          ) : (
            <button
              type="button"
              onClick={startNoteEdit}
              title="Tap to edit name"
              className="pointer-events-auto block max-w-full truncate rounded-lg px-1 text-left font-semibold active:bg-pine-soft"
            >
              {transaction.note ? (
                transaction.note
              ) : (
                <span className="font-normal text-ink-faint">Add name</span>
              )}
              <span className="ml-1.5 font-normal text-ink-faint">
                · {transaction.date.slice(8)}
              </span>
            </button>
          )}
          <p className="truncate px-1 text-xs text-ink-muted">
            {cat?.name ?? 'Unknown'}
            {' · '}
            {formatAmount(transaction.amount, transaction.originalCurrency)}
          </p>
        </div>

        <div className="pointer-events-auto shrink-0">
          <EditableCHFAmount
            transaction={transaction}
            base={base}
            rates={rates}
            money={money}
          />
        </div>
        <button
          type="button"
          aria-label="Delete"
          className="pointer-events-auto shrink-0 rounded-xl p-2 text-ink-faint active:bg-coral-soft active:text-coral"
          onClick={() => void db.transactions.delete(transaction.id)}
        >
          <Trash2 className="size-4" />
        </button>
        {checkMode && (
          <span
            aria-hidden="true"
            className={`flex size-6 shrink-0 items-center justify-center rounded-full border-2 ${
              selected ? 'border-pine bg-pine text-white' : 'border-line'
            }`}
          >
            {selected && <Check className="size-3.5" strokeWidth={3} />}
          </span>
        )}
      </div>

      {editing === 'category' && (
        <div className="relative mt-3 border-t border-line pt-3">
          <CategorySelect
            categories={categories}
            value={transaction.categoryId}
            onChange={(id) => void changeCategory(id)}
          />
        </div>
      )}
    </li>
  )
}

function EditableCHFAmount({
  transaction,
  base,
  rates,
  money,
}: {
  transaction: Transaction
  base: CurrencyCode
  rates: Record<string, number>
  money: (amountCHF: number, compact?: boolean) => string
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  function startEdit() {
    setValue(
      String(roundAmount(fromCHF(transaction.amountInCHF, base, rates), base)),
    )
    setEditing(true)
  }

  async function commit() {
    const num = parseFloat(value.replace(',', '.'))
    if (!Number.isFinite(num) || num === 0) {
      setEditing(false)
      return
    }
    const { amountInCHF } = toCHF(num, base, rates)
    const amount =
      transaction.originalCurrency === 'CHF'
        ? amountInCHF
        : amountInCHF * transaction.exchangeRateUsed

    await db.transactions.update(transaction.id, {
      amountInCHF,
      amount,
    })
    setEditing(false)
  }

  if (editing) {
    const negative = isAmountNegative(value)
    return (
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label={negative ? 'Make positive' : 'Make negative'}
          aria-pressed={negative}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setValue((v) => toggleAmountSign(v))}
          className={`flex size-8 items-center justify-center rounded-lg border text-base font-semibold ${
            negative
              ? 'border-coral bg-coral-soft text-coral'
              : 'border-line bg-white text-ink-muted'
          }`}
        >
          {negative ? '−' : '+'}
        </button>
        <input
          ref={inputRef}
          type="text"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void commit()
            }
            if (e.key === 'Escape') setEditing(false)
          }}
          className="font-display w-[5.5rem] rounded-xl border border-pine bg-white px-2 py-1 text-right text-lg font-semibold text-ink outline-none ring-2 ring-pine/20"
          aria-label={`Edit amount in ${base}`}
        />
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={startEdit}
      className="font-display shrink-0 rounded-lg px-1 text-lg font-semibold text-ink active:bg-pine-soft"
      title="Tap to edit"
    >
      {money(transaction.amountInCHF)}
    </button>
  )
}
