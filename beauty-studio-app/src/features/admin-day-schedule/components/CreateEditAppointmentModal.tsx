import { useEffect, useMemo, useRef, useState } from 'react'
import {
  getAppointmentServicesLookup,
  getBookableEmployeesLookup,
  type AppointmentServiceLookup,
  type BookableEmployeeLookup,
} from '../api'
import type { AppointmentDraft, AppointmentStatusOption } from '../types'
import { lookupClientByPhone } from '../../clients/api'
import { formatUaPhoneInput, isCompleteUaPhone } from '../../../utils/uaPhone'

interface CreateEditAppointmentModalProps {
  mode: 'create' | 'edit'
  appointmentId?: number
  draft: AppointmentDraft
  statusOptions: AppointmentStatusOption[]
  /** У режимі редагування — ім’я клієнта замість поля Client ID */
  editClientName?: string
  onChange: (draft: AppointmentDraft) => void
  onClose: () => void
  initialClientPhone?: string
  onAddClient?: (phone: string) => void
  onSave: () => void
  isSaving: boolean
  /** Помилки збереження / валідації з батьківської сторінки (графік, конфлікт часу тощо) */
  saveError?: string | null
  /** Викликати після зміни часу візиту або майстра, щоб прибрати застарілу помилку збереження */
  onClearSaveError?: () => void
  /** Відкрити картку клієнта (клік по імені в модалці) */
  onOpenClient?: (clientId: number) => void
  /** Скасувати запис (статус «Скасовано») — лише режим редагування */
  onCancelRecord?: () => void | Promise<void>
}

function addMinutesToDatetimeLocal(isoLocal: string, minutes: number): string {
  const date = new Date(isoLocal)
  if (Number.isNaN(date.getTime())) {
    return isoLocal
  }
  date.setMinutes(date.getMinutes() + minutes)
  const offset = date.getTimezoneOffset()
  const local = new Date(date.getTime() - offset * 60 * 1000)
  return local.toISOString().slice(0, 16)
}

function employeeLabel(e: BookableEmployeeLookup): string {
  return `${e.firstName} ${e.lastName}`.trim()
}

function AppointmentStatusIcon({ statusId }: { statusId: number }) {
  const svgProps = {
    className: 'appointment-modal__status-icon-svg',
    width: 18,
    height: 18,
    viewBox: '0 0 24 24',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg' as const,
  }
  switch (statusId) {
    case 1:
      return (
        <svg {...svgProps}>
          <path
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 6v6h4.5m6.9 0a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      )
    case 2:
      return (
        <svg {...svgProps}>
          <path
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      )
    case 3:
      return (
        <svg {...svgProps}>
          <path
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M15.182 15.182a4.5 4.5 0 01-6.364 0M21 12a9 9 0 11-18 0 9 9 0 0118 0zM9.75 9.75h.008v.008H9.75V9.75zm4.494 0h.008v.008h-.008V9.75z"
          />
        </svg>
      )
    case 4:
      return (
        <svg {...svgProps}>
          <path
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M4.5 12.75l6 6 9-13.5"
          />
        </svg>
      )
    case 5:
      return (
        <svg {...svgProps}>
          <path
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9.75 9.75l4.5 4.5m0-4.5-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      )
    default:
      return (
        <svg {...svgProps}>
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" />
        </svg>
      )
  }
}

export function CreateEditAppointmentModal({
  mode,
  appointmentId,
  draft,
  statusOptions,
  editClientName,
  onChange,
  onClose,
  initialClientPhone,
  onAddClient,
  onSave,
  isSaving,
  saveError,
  onClearSaveError,
  onOpenClient,
  onCancelRecord,
}: CreateEditAppointmentModalProps) {
  const [services, setServices] = useState<AppointmentServiceLookup[]>([])
  const [employees, setEmployees] = useState<BookableEmployeeLookup[]>([])
  const [lookupsLoading, setLookupsLoading] = useState(true)
  const [lookupsError, setLookupsError] = useState<string | null>(null)

  const [bulkPickerOpen, setBulkPickerOpen] = useState(false)
  const [bulkSearch, setBulkSearch] = useState('')
  const [bulkSelectedIds, setBulkSelectedIds] = useState<number[]>([])
  const bulkPickerWrapRef = useRef<HTMLDivElement | null>(null)

  const title =
    mode === 'create'
      ? 'Запис'
      : appointmentId != null
        ? `Запис #${appointmentId}`
        : 'Запис'

  const [phoneInput, setPhoneInput] = useState<string>(initialClientPhone ?? '')
  const [lookupState, setLookupState] = useState<'idle' | 'loading' | 'found' | 'notFound' | 'error'>('idle')
  const [lookupClientName, setLookupClientName] = useState<string | null>(null)
  const [lookupError, setLookupError] = useState<string | null>(null)
  const lookupRequestIdRef = useRef(0)

  const draftRef = useRef(draft)
  useEffect(() => {
    draftRef.current = draft
  }, [draft])

  useEffect(() => {
    if (!bulkPickerOpen) {
      return
    }
    const onDocMouseDown = (e: MouseEvent): void => {
      const wrap = bulkPickerWrapRef.current
      if (wrap && !wrap.contains(e.target as Node)) {
        setBulkPickerOpen(false)
        setBulkSearch('')
        setBulkSelectedIds([])
      }
    }
    document.addEventListener('mousedown', onDocMouseDown)
    return () => document.removeEventListener('mousedown', onDocMouseDown)
  }, [bulkPickerOpen])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setLookupsLoading(true)
      setLookupsError(null)
      try {
        const [svcList, empList] = await Promise.all([getAppointmentServicesLookup(), getBookableEmployeesLookup()])
        if (cancelled) {
          return
        }
        setServices(svcList)
        setEmployees(empList)
      } catch (e) {
        if (!cancelled) {
          setLookupsError(e instanceof Error ? e.message : 'Не вдалося завантажити послуги та майстрів.')
        }
      } finally {
        if (!cancelled) {
          setLookupsLoading(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (mode !== 'create') {
      return
    }

    setPhoneInput(formatUaPhoneInput(initialClientPhone ?? ''))
    setLookupState('idle')
    setLookupClientName(null)
    setLookupError(null)
  }, [initialClientPhone, mode])

  useEffect(() => {
    if (mode !== 'create') {
      return
    }

    const formatted = formatUaPhoneInput(phoneInput)
    if (!formatted || !isCompleteUaPhone(formatted)) {
      setLookupState('idle')
      setLookupClientName(null)
      setLookupError(null)
      if (draftRef.current.clientId != null) {
        onChange({ ...draftRef.current, clientId: null })
      }
      return
    }

    const requestId = ++lookupRequestIdRef.current

    const timer = window.setTimeout(async () => {
      setLookupState('loading')
      setLookupClientName(null)
      setLookupError(null)

      try {
        const found = await lookupClientByPhone(formatted)
        if (requestId !== lookupRequestIdRef.current) {
          return
        }

        setLookupClientName(`${found.firstName} ${found.lastName}`.trim())
        setLookupState('found')
        onChange({ ...draftRef.current, clientId: found.id })
      } catch (e) {
        if (requestId !== lookupRequestIdRef.current) {
          return
        }

        const message = e instanceof Error ? e.message : 'Помилка пошуку клієнта.'
        const lower = message.toLowerCase()
        if (lower.includes('client not found')) {
          setLookupState('notFound')
          setLookupClientName(null)
          setLookupError(null)
          onChange({ ...draftRef.current, clientId: null })
          return
        }

        setLookupState('error')
        setLookupClientName(null)
        setLookupError(message)
        onChange({ ...draftRef.current, clientId: null })
      }
    }, 600)

    return () => window.clearTimeout(timer)
  }, [mode, onChange, phoneInput])

  const serviceById = useMemo(() => new Map(services.map((s) => [s.id, s])), [services])

  const bulkFilteredServices = useMemo(() => {
    const q = bulkSearch.trim().toLowerCase()
    if (!q) {
      return services
    }
    return services.filter((s) => s.name.toLowerCase().includes(q))
  }, [services, bulkSearch])

  const lineDetails = useMemo(() => {
    return draft.serviceLines.map((line) => {
      const s = serviceById.get(line.serviceId)
      const qty = Math.max(1, line.quantity)
      return {
        serviceId: line.serviceId,
        quantity: qty,
        service: s,
        lineTotal: s ? s.priceFrom * qty : 0,
        durationPart: s ? s.durationMinutes * qty : 0,
      }
    })
  }, [draft.serviceLines, serviceById])

  const baseAmount = useMemo(() => lineDetails.reduce((sum, row) => sum + row.lineTotal, 0), [lineDetails])
  const finalAmount = useMemo(() => Math.max(0, baseAmount - draft.discountAmount), [baseAmount, draft.discountAmount])

  const onStartChange = (startDate: string): void => {
    const minutes = lineDetails.reduce((sum, row) => sum + row.durationPart, 0)
    const endDate = minutes > 0 ? addMinutesToDatetimeLocal(startDate, minutes) : draft.endDate
    onChange({ ...draft, startDate, endDate })
  }

  useEffect(() => {
    if (services.length === 0) {
      return
    }
    const map = new Map(services.map((s) => [s.id, s]))
    const current = draftRef.current
    let lines = current.serviceLines.map((l) => ({ ...l, quantity: Math.max(1, Math.floor(l.quantity) || 1) }))

    if (lines.length === 0) {
      const first = services[0]
      onChange({
        ...current,
        serviceLines: [{ serviceId: first.id, quantity: 1 }],
        serviceId: first.id,
        totalAmount: first.priceFrom,
        endDate: addMinutesToDatetimeLocal(current.startDate, first.durationMinutes),
        discountAmount: Math.min(current.discountAmount, first.priceFrom),
      })
      return
    }

    let linesMutated = false
    lines = lines.map((l) => {
      if (map.has(l.serviceId)) {
        return l
      }
      linesMutated = true
      return { serviceId: services[0].id, quantity: l.quantity }
    })

    let total = 0
    let minutes = 0
    for (const l of lines) {
      const s = map.get(l.serviceId)
      if (!s) {
        return
      }
      total += s.priceFrom * l.quantity
      minutes += s.durationMinutes * l.quantity
    }

    const newEnd = addMinutesToDatetimeLocal(current.startDate, minutes)
    const sid0 = lines[0].serviceId
    let discount = current.discountAmount
    if (discount > total) {
      discount = total
    }

    const linesJson = JSON.stringify(lines)
    const prevJson = JSON.stringify(current.serviceLines)
    const serviceLinesChanged = linesMutated || linesJson !== prevJson
    const needUpdate =
      serviceLinesChanged ||
      Math.abs(current.totalAmount - total) > 0.005 ||
      current.endDate !== newEnd ||
      current.serviceId !== sid0 ||
      current.discountAmount !== discount

    if (needUpdate) {
      onChange({
        ...current,
        serviceLines: lines,
        totalAmount: total,
        endDate: newEnd,
        serviceId: sid0,
        discountAmount: discount,
      })
    }
  }, [services, draft.serviceLines, draft.startDate, onChange])

  const updateServiceLine = (index: number, patch: Partial<{ serviceId: number; quantity: number }>): void => {
    const next = draft.serviceLines.map((l, i) => (i === index ? { ...l, ...patch } : l))
    onChange({ ...draft, serviceLines: next })
  }

  const toggleBulkServiceId = (serviceId: number): void => {
    setBulkSelectedIds((prev) => (prev.includes(serviceId) ? prev.filter((id) => id !== serviceId) : [...prev, serviceId]))
  }

  const applyBulkServices = (mode: 'append' | 'replace'): void => {
    if (bulkSelectedIds.length === 0 || services.length === 0) {
      return
    }
    const newLines = bulkSelectedIds.map((serviceId) => ({ serviceId, quantity: 1 }))
    onChange({
      ...draft,
      serviceLines: mode === 'replace' ? newLines : [...draft.serviceLines, ...newLines],
    })
    setBulkSelectedIds([])
    setBulkSearch('')
    setBulkPickerOpen(false)
  }

  const closeBulkPicker = (): void => {
    setBulkPickerOpen(false)
    setBulkSearch('')
    setBulkSelectedIds([])
  }

  const removeServiceLine = (index: number): void => {
    if (draft.serviceLines.length <= 1) {
      return
    }
    onChange({
      ...draft,
      serviceLines: draft.serviceLines.filter((_, i) => i !== index),
    })
  }

  useEffect(() => {
    if (employees.length === 0) {
      return
    }
    const valid = employees.some((e) => e.id === draft.employeeId)
    if (!valid) {
      onChange({ ...draftRef.current, employeeId: employees[0].id })
    }
  }, [employees, draft.employeeId, onChange])

  const prevSaveRelevant = useRef<{
    start: string
    end: string
    employeeId: number
    clientId: number | null
    discountAmount: number
    totalAmount: number
    serviceLines: string
  } | null>(null)
  useEffect(() => {
    const cur = {
      start: draft.startDate,
      end: draft.endDate,
      employeeId: draft.employeeId,
      clientId: draft.clientId,
      discountAmount: draft.discountAmount,
      totalAmount: draft.totalAmount,
      serviceLines: JSON.stringify(draft.serviceLines),
    }
    if (prevSaveRelevant.current === null) {
      prevSaveRelevant.current = cur
      return
    }
    const p = prevSaveRelevant.current
    if (
      p.start !== cur.start ||
      p.end !== cur.end ||
      p.employeeId !== cur.employeeId ||
      p.clientId !== cur.clientId ||
      p.discountAmount !== cur.discountAmount ||
      p.totalAmount !== cur.totalAmount ||
      p.serviceLines !== cur.serviceLines
    ) {
      onClearSaveError?.()
    }
    prevSaveRelevant.current = cur
  }, [
    draft.startDate,
    draft.endDate,
    draft.employeeId,
    draft.clientId,
    draft.discountAmount,
    draft.totalAmount,
    draft.serviceLines,
    onClearSaveError,
  ])

  return (
    <div className="modal-backdrop">
      <section className="modal modal--appointment">
        <header className="modal__header">
          <div>
            <h2>{title}</h2>
          </div>
          <button type="button" onClick={onClose} className="modal__close-btn" aria-label="Закрити">
            ×
          </button>
        </header>

        <div className="appointment-modal__status-track" role="tablist" aria-label="Статус запису">
          {statusOptions.map((status) => (
            <button
              key={status.id}
              type="button"
              role="tab"
              aria-selected={draft.statusId === status.id}
              className={`appointment-modal__status-tab${draft.statusId === status.id ? ' is-active' : ''}`}
              onClick={() => onChange({ ...draft, statusId: status.id })}
            >
              <span className="appointment-modal__status-tab-icon" aria-hidden>
                <AppointmentStatusIcon statusId={status.id} />
              </span>
              <span className="appointment-modal__status-tab-text">{status.name}</span>
            </button>
          ))}
        </div>

        <section className="appointment-modal__section appointment-modal__section--client">
          <div className="appointment-modal__section-head">
            <h3>Клієнт</h3>
          </div>

          {mode === 'create' ? (
            <>
              <p className="appointment-modal__client-hint">Введіть номер телефону — знайдемо картку в базі.</p>
              <div className="appointment-modal__client-toolbar">
                <div className="appointment-modal__search-field">
                  <span className="appointment-modal__search-icon" aria-hidden>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path
                        d="M21 21l-4.35-4.35M10.5 18a7.5 7.5 0 110-15 7.5 7.5 0 010 15z"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <input
                    type="tel"
                    className="appointment-modal__search-input"
                    value={phoneInput}
                    onChange={(event) => {
                      const next = formatUaPhoneInput(event.target.value)
                      setPhoneInput(next)
                      setLookupState('idle')
                      setLookupClientName(null)
                      setLookupError(null)
                      onChange({ ...draftRef.current, clientId: null })
                    }}
                    placeholder="+380 XX XXX XX XX"
                    autoComplete="tel"
                  />
                </div>
                {lookupState === 'notFound' && onAddClient ? (
                  <button
                    type="button"
                    className="appointment-modal__btn-new-client"
                    onClick={() => onAddClient(formatUaPhoneInput(phoneInput))}
                    disabled={!isCompleteUaPhone(formatUaPhoneInput(phoneInput))}
                  >
                    Новий
                  </button>
                ) : null}
              </div>

              {lookupState === 'loading' ? <p className="appointment-modal__lookup-state">Пошук…</p> : null}

              {lookupState === 'found' && lookupClientName ? (
                <div className="appointment-modal__lookup-result">
                  <span className="appointment-modal__lookup-result-mark" aria-hidden>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path
                        d="M9 12.75 11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        stroke="currentColor"
                        strokeWidth="1.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </span>
                  <span className="appointment-modal__lookup-result-text">
                    {draft.clientId != null && onOpenClient ? (
                      <button
                        type="button"
                        className="appointment-modal__lookup-name-btn"
                        onClick={() => onOpenClient(draft.clientId!)}
                      >
                        <strong>{lookupClientName}</strong>
                      </button>
                    ) : (
                      <strong>{lookupClientName}</strong>
                    )}
                    <span className="appointment-modal__lookup-result-sub">Клієнта знайдено</span>
                  </span>
                </div>
              ) : null}

              {lookupState === 'error' && lookupError ? (
                <div className="appointment-modal__lookup-error">{lookupError}</div>
              ) : null}
            </>
          ) : draft.clientId != null && onOpenClient && editClientName ? (
            <button
              type="button"
              className="appointment-modal__client-name-link"
              onClick={() => onOpenClient(draft.clientId!)}
            >
              {editClientName}
            </button>
          ) : (
            <p className="appointment-modal__client-readonly">
              {editClientName ?? `Клієнт #${draft.clientId ?? '—'}`}
            </p>
          )}
        </section>

        <section className="appointment-modal__section appointment-modal__section--services">
          <div className="appointment-modal__services-head">
            <h3>Послуги</h3>
          </div>
          {lookupsLoading ? <p className="appointment-modal__lookups-loading">Завантаження списків…</p> : null}
          {lookupsError ? <div className="appointment-modal__lookup-error">{lookupsError}</div> : null}

          {!lookupsLoading && !lookupsError ? (
            <>
              <label className="appointment-modal__field-block appointment-modal__field-block--full">
                <span className="appointment-modal__field-label">Майстер</span>
                <select
                  value={draft.employeeId}
                  onChange={(event) => onChange({ ...draft, employeeId: Number(event.target.value) })}
                  disabled={employees.length === 0}
                >
                  {employees.length === 0 ? <option value={0}>Немає майстрів</option> : null}
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {employeeLabel(e)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="appointment-modal__service-lines">
                {draft.serviceLines.map((line, index) => (
                  <div key={`svc-line-${index}`} className="appointment-modal__service-line">
                    <label className="appointment-modal__field-block appointment-modal__service-line-service">
                      <span className="appointment-modal__field-label">Послуга {draft.serviceLines.length > 1 ? `#${index + 1}` : ''}</span>
                      <select
                        value={line.serviceId}
                        onChange={(event) => updateServiceLine(index, { serviceId: Number(event.target.value) })}
                        disabled={services.length === 0}
                      >
                        {services.length === 0 ? <option value={0}>Немає послуг</option> : null}
                        {services.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.durationMinutes} хв, {s.priceFrom.toFixed(2)}₴)
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="appointment-modal__field-block appointment-modal__service-line-qty">
                      <span className="appointment-modal__field-label">Кількість</span>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={line.quantity}
                        onChange={(event) =>
                          updateServiceLine(index, { quantity: Math.max(1, Math.floor(Number(event.target.value)) || 1) })
                        }
                      />
                    </label>
                    {draft.serviceLines.length > 1 ? (
                      <button
                        type="button"
                        className="appointment-modal__remove-service-line"
                        onClick={() => removeServiceLine(index)}
                        aria-label="Прибрати послугу"
                      >
                        ×
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>

              {lineDetails.length > 0 ? (
                <div className="appointment-modal__mini-table">
                  <div className="appointment-modal__mini-cols-head" aria-hidden>
                    <span>Послуга</span>
                    <span>Час</span>
                    <span>Кіл.</span>
                    <span>Всього</span>
                  </div>
                  {lineDetails.map((row, idx) => (
                    <div key={`mini-${row.serviceId}-${idx}`} className="appointment-modal__mini-cols-row">
                      <span>{row.service?.name ?? '—'}</span>
                      <span>{row.durationPart ? `${row.durationPart} хв` : '—'}</span>
                      <span>{row.quantity}</span>
                      <span className="appointment-modal__mini-cols-total">{row.lineTotal.toFixed(2)}₴</span>
                    </div>
                  ))}
                </div>
              ) : null}

              <div className="appointment-modal__bulk-wrap" ref={bulkPickerWrapRef}>
                <button
                  type="button"
                  className="appointment-modal__bulk-trigger"
                  disabled={services.length === 0}
                  aria-expanded={bulkPickerOpen}
                  onClick={() => {
                    if (bulkPickerOpen) {
                      closeBulkPicker()
                    } else {
                      setBulkPickerOpen(true)
                    }
                  }}
                >
                  <span>Оберіть послугу (можна кілька відразу)</span>
                  <span className="appointment-modal__bulk-trigger-chevron" aria-hidden>
                    {bulkPickerOpen ? '▲' : '▼'}
                  </span>
                </button>

                {bulkPickerOpen ? (
                  <div className="appointment-modal__bulk-panel" role="dialog" aria-label="Вибір послуг">
                    <input
                      type="search"
                      className="appointment-modal__bulk-search"
                      placeholder="Пошук послуги…"
                      value={bulkSearch}
                      onChange={(e) => setBulkSearch(e.target.value)}
                      autoFocus
                    />
                    <ul className="appointment-modal__bulk-list">
                      {bulkFilteredServices.length === 0 ? (
                        <li className="appointment-modal__bulk-empty">Нічого не знайдено.</li>
                      ) : (
                        bulkFilteredServices.map((s) => (
                          <li key={s.id} className="appointment-modal__bulk-item">
                            <label className="appointment-modal__bulk-label">
                              <input
                                type="checkbox"
                                checked={bulkSelectedIds.includes(s.id)}
                                onChange={() => toggleBulkServiceId(s.id)}
                              />
                              <span className="appointment-modal__bulk-item-text">
                                <span className="appointment-modal__bulk-item-name">{s.name}</span>
                                <span className="appointment-modal__bulk-item-meta">
                                  {s.durationMinutes} хв · {s.priceFrom.toFixed(2)}₴
                                </span>
                              </span>
                            </label>
                          </li>
                        ))
                      )}
                    </ul>
                    <div className="appointment-modal__bulk-footer">
                      <button type="button" className="appointment-modal__bulk-cancel" onClick={closeBulkPicker}>
                        Скасувати
                      </button>
                      <div className="appointment-modal__bulk-footer-actions">
                        <button
                          type="button"
                          className="appointment-modal__bulk-append"
                          onClick={() => applyBulkServices('append')}
                          disabled={bulkSelectedIds.length === 0}
                        >
                          Додати до списку{bulkSelectedIds.length > 0 ? ` (${bulkSelectedIds.length})` : ''}
                        </button>
                        <button
                          type="button"
                          className="appointment-modal__bulk-apply"
                          onClick={() => applyBulkServices('replace')}
                          disabled={bulkSelectedIds.length === 0}
                        >
                          Лишити лише обрані{bulkSelectedIds.length > 0 ? ` (${bulkSelectedIds.length})` : ''}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          <div className="appointment-modal__services-footer">
            <label className="appointment-modal__discount-line">
              <input
                type="checkbox"
                checked={draft.discountAmount > 0}
                onChange={(event) => {
                  if (event.target.checked) {
                    const ta = baseAmount
                    const suggested = ta > 0 ? Math.min(ta, Math.max(0.01, Math.round(ta * 0.1 * 100) / 100)) : 0
                    onChange({ ...draft, discountAmount: suggested })
                  } else {
                    onChange({ ...draft, discountAmount: 0 })
                  }
                }}
              />
              Застосувати знижку
            </label>
            {draft.discountAmount > 0 ? (
              <label className="appointment-modal__discount-input">
                <span className="appointment-modal__field-label">Знижка (₴)</span>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.discountAmount}
                  onChange={(event) => onChange({ ...draft, discountAmount: Number(event.target.value) })}
                />
              </label>
            ) : null}
            <div className="appointment-modal__grand-total">
              <span>Всього:</span>
              <strong>{finalAmount.toFixed(2)}₴</strong>
            </div>
          </div>
        </section>

        <section className="appointment-modal__section appointment-modal__section--time">
          <div className="appointment-modal__section-head appointment-modal__section-head--plain">
            <h3>Час візиту</h3>
          </div>
          <div className="modal__grid">
            <label>
              Початок
              <input type="datetime-local" value={draft.startDate} onChange={(event) => onStartChange(event.target.value)} />
            </label>

            <label>
              Кінець
              <input
                type="datetime-local"
                className="appointment-modal__datetime-readonly"
                value={draft.endDate}
                readOnly
                title="Розраховується автоматично за тривалістю послуги"
              />
              <small className="appointment-modal__end-hint">За сумарною тривалістю всіх послуг</small>
            </label>
          </div>
        </section>

        <section className="appointment-modal__section appointment-modal__section--note-plain">
          <div className="appointment-modal__section-head appointment-modal__section-head--plain">
            <h3>Примітки</h3>
          </div>
          <label className="modal__note appointment-modal__note">
            <textarea value={draft.note} rows={4} onChange={(event) => onChange({ ...draft, note: event.target.value })} />
          </label>
        </section>

        {saveError ? (
          <div className="appointment-modal__save-error" role="alert">
            {saveError}
          </div>
        ) : null}

        <footer className="modal__footer modal__footer--split">
          <div className="modal__footer-start">
            {mode === 'edit' && onCancelRecord ? (
              <button
                type="button"
                className="modal__btn modal__btn--danger-ghost"
                disabled={isSaving}
                onClick={() => void onCancelRecord()}
              >
                Скасувати запис
              </button>
            ) : null}
          </div>
          <div className="modal__footer-actions">
            <button type="button" onClick={onClose} className="modal__btn modal__btn--ghost" disabled={isSaving}>
              Скасувати
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving || (mode === 'create' && draft.clientId == null) || lookupsLoading || !!lookupsError}
              className="modal__btn modal__btn--primary"
            >
              {isSaving ? 'Збереження...' : 'Зберегти'}
            </button>
          </div>
        </footer>
      </section>
    </div>
  )
}
