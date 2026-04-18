import { useEffect, useMemo, useRef, useState } from 'react'
import {
  getAppointmentServicesLookup,
  getBookableEmployeesLookup,
  type AppointmentServiceLookup,
  type BookableEmployeeLookup,
} from '../api'
import type { AppointmentDraft, AppointmentStatusOption } from '../types'
import { lookupClientByPhone } from '../../clients/api'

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

    setPhoneInput(initialClientPhone ?? '')
    setLookupState('idle')
    setLookupClientName(null)
    setLookupError(null)
  }, [initialClientPhone, mode])

  useEffect(() => {
    if (mode !== 'create') {
      return
    }

    const normalized = phoneInput.trim()
    if (!normalized) {
      setLookupState('idle')
      setLookupClientName(null)
      setLookupError(null)
      return
    }

    if (draft.clientId != null) {
      setLookupState('found')
      setLookupError(null)
      return
    }

    const requestId = ++lookupRequestIdRef.current

    const timer = window.setTimeout(async () => {
      setLookupState('loading')
      setLookupClientName(null)
      setLookupError(null)

      try {
        const found = await lookupClientByPhone(normalized)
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
  }, [draft.clientId, mode, onChange, phoneInput])

  const serviceById = useMemo(() => new Map(services.map((s) => [s.id, s])), [services])

  const selectedService = serviceById.get(draft.serviceId)
  const baseAmount = selectedService ? selectedService.priceFrom : draft.totalAmount
  const finalAmount = useMemo(() => Math.max(0, baseAmount - draft.discountAmount), [baseAmount, draft.discountAmount])

  const applyServiceChoice = (serviceId: number): void => {
    const s = serviceById.get(serviceId)
    const current = draftRef.current
    if (!s) {
      onChange({ ...current, serviceId })
      return
    }
    onChange({
      ...current,
      serviceId,
      totalAmount: s.priceFrom,
      endDate: addMinutesToDatetimeLocal(current.startDate, s.durationMinutes),
    })
  }

  const onStartChange = (startDate: string): void => {
    const s = serviceById.get(draft.serviceId)
    const endDate = s ? addMinutesToDatetimeLocal(startDate, s.durationMinutes) : draft.endDate
    onChange({ ...draft, startDate, endDate })
  }

  useEffect(() => {
    if (services.length === 0) {
      return
    }
    const s = serviceById.get(draft.serviceId)
    if (!s) {
      return
    }
    const current = draftRef.current
    const newEnd = addMinutesToDatetimeLocal(current.startDate, s.durationMinutes)
    let discount = current.discountAmount
    if (discount > s.priceFrom) {
      discount = s.priceFrom
    }
    const totalMatch = Math.abs(current.totalAmount - s.priceFrom) < 0.005
    const endMatch =
      Math.abs(new Date(current.endDate).getTime() - new Date(newEnd).getTime()) < 60_000
    const discountMatch = current.discountAmount === discount
    if (!totalMatch || !endMatch || !discountMatch) {
      onChange({
        ...current,
        totalAmount: s.priceFrom,
        endDate: newEnd,
        discountAmount: discount,
      })
    }
  }, [draft.serviceId, draft.startDate, services, serviceById, onChange])

  useEffect(() => {
    if (mode !== 'create' || services.length === 0) {
      return
    }
    const valid = services.some((s) => s.id === draft.serviceId)
    if (!valid) {
      const first = services[0]
      onChange({
        ...draftRef.current,
        serviceId: first.id,
        totalAmount: first.priceFrom,
        endDate: addMinutesToDatetimeLocal(draftRef.current.startDate, first.durationMinutes),
      })
    }
  }, [services, mode, draft.serviceId, onChange])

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
  } | null>(null)
  useEffect(() => {
    const cur = {
      start: draft.startDate,
      end: draft.endDate,
      employeeId: draft.employeeId,
      clientId: draft.clientId,
      discountAmount: draft.discountAmount,
      totalAmount: draft.totalAmount,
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
      p.totalAmount !== cur.totalAmount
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
                      const next = event.target.value
                      setPhoneInput(next)
                      setLookupState('idle')
                      setLookupClientName(null)
                      setLookupError(null)
                      onChange({ ...draftRef.current, clientId: null })
                    }}
                    placeholder="Пошук…"
                    autoComplete="tel"
                  />
                </div>
                {lookupState === 'notFound' && onAddClient ? (
                  <button
                    type="button"
                    className="appointment-modal__btn-new-client"
                    onClick={() => onAddClient(phoneInput.trim())}
                    disabled={!phoneInput.trim()}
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
              <div className="appointment-modal__services-fields">
                <label className="appointment-modal__field-block">
                  <span className="appointment-modal__field-label">Послуга</span>
                  <select
                    value={draft.serviceId}
                    onChange={(event) => applyServiceChoice(Number(event.target.value))}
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

                <label className="appointment-modal__field-block">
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
              </div>

              {selectedService ? (
                <div className="appointment-modal__mini-table">
                  <div className="appointment-modal__mini-cols-head" aria-hidden>
                    <span>Час</span>
                    <span>Кіл.</span>
                    <span>Ціна</span>
                    <span>Всього</span>
                  </div>
                  <div className="appointment-modal__mini-cols-row">
                    <span>{selectedService.durationMinutes} хв</span>
                    <span>1</span>
                    <span>{baseAmount.toFixed(2)}₴</span>
                    <span className="appointment-modal__mini-cols-total">{finalAmount.toFixed(2)}₴</span>
                  </div>
                </div>
              ) : null}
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
              <small className="appointment-modal__end-hint">За тривалістю обраної послуги</small>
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
