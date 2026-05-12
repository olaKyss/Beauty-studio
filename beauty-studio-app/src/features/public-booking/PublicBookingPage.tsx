import { useCallback, useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  createPublicAppointment,
  getAvailableDates,
  getBookingMeta,
  getEmployeesForDate,
  getServiceCategories,
  getServices,
  getTimeSlots,
  type PublicEmployee,
  type PublicService,
  type PublicTimeSlot,
} from './api'
import './publicBooking.css'
import { formatUaPhoneInput, isCompleteUaPhone } from '../../utils/uaPhone'
import { employeePhotoUrl } from '../employees/api'

function formatYmd(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

function formatSlotLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
}

/** Напр.: «2 квітня» або «2 квітня 2027 р.», якщо не поточний рік */
function formatConfirmationDate(iso: string): string {
  const d = new Date(iso)
  const y = d.getFullYear()
  const nowY = new Date().getFullYear()
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }
  if (y !== nowY) {
    opts.year = 'numeric'
  }
  return d.toLocaleDateString('uk-UA', opts)
}

function formatConfirmationTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' })
}

const SUCCESS_STORAGE_KEY = 'beautyStudio.publicBookingSuccess'
const SUCCESS_MAX_AGE_MS = 30 * 60 * 1000

interface BookingSuccessSnapshot {
  salonId: number
  startDate: string
  metaName: string | null
  serviceName: string | null
  savedAt: number
}

function readStoredSuccess(salonId: number): BookingSuccessSnapshot | null {
  try {
    const raw = sessionStorage.getItem(SUCCESS_STORAGE_KEY)
    if (!raw) {
      return null
    }
    const data = JSON.parse(raw) as BookingSuccessSnapshot
    if (data.salonId !== salonId) {
      return null
    }
    if (Date.now() - data.savedAt > SUCCESS_MAX_AGE_MS) {
      sessionStorage.removeItem(SUCCESS_STORAGE_KEY)
      return null
    }
    return data
  } catch {
    return null
  }
}

function persistSuccess(snapshot: BookingSuccessSnapshot): void {
  sessionStorage.setItem(SUCCESS_STORAGE_KEY, JSON.stringify(snapshot))
}

function clearStoredSuccess(): void {
  sessionStorage.removeItem(SUCCESS_STORAGE_KEY)
}

type WizardStep = 1 | 2 | 3 | 4

export function PublicBookingPage() {
  const { salonId: salonIdParam } = useParams<{ salonId: string }>()
  const salonId = Number(salonIdParam)

  const [metaName, setMetaName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const [step, setStep] = useState<WizardStep>(1)
  const [successInfo, setSuccessInfo] = useState<BookingSuccessSnapshot | null>(() => {
    if (typeof sessionStorage === 'undefined') {
      return null
    }
    if (!Number.isFinite(salonId) || salonId < 1) {
      return null
    }
    return readStoredSuccess(salonId)
  })

  const [availableSet, setAvailableSet] = useState<Set<string>>(new Set())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)

  const [employees, setEmployees] = useState<PublicEmployee[]>([])
  const [selectedEmployee, setSelectedEmployee] = useState<PublicEmployee | null>(null)

  const [servicesByCategory, setServicesByCategory] = useState<Map<string, PublicService[]>>(new Map())
  const [selectedService, setSelectedService] = useState<PublicService | null>(null)

  const [slots, setSlots] = useState<PublicTimeSlot[]>([])
  const [selectedSlot, setSelectedSlot] = useState<PublicTimeSlot | null>(null)
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [phone, setPhone] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const range = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const from = formatYmd(today)
    const to = formatYmd(addDays(today, 90))
    return { from, to }
  }, [])

  const loadInitial = useCallback(async () => {
    if (!Number.isFinite(salonId) || salonId < 1) {
      setError('Некоректне посилання на салон.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const [meta, dates] = await Promise.all([
        getBookingMeta(salonId),
        getAvailableDates(salonId, range.from, range.to),
      ])
      setMetaName(meta.name)
      setAvailableSet(new Set(dates))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося завантажити дані.')
    } finally {
      setLoading(false)
    }
  }, [salonId, range.from, range.to])

  useEffect(() => {
    void loadInitial()
  }, [loadInitial])

  useEffect(() => {
    if (!selectedDate || !Number.isFinite(salonId)) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const list = await getEmployeesForDate(salonId, selectedDate)
        if (!cancelled) {
          setEmployees(list)
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Не вдалося завантажити майстрів.')
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [salonId, selectedDate])

  useEffect(() => {
    if (!Number.isFinite(salonId)) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const [categories, services] = await Promise.all([
          getServiceCategories(salonId),
          getServices(salonId),
        ])
        if (cancelled) {
          return
        }
        const order = new Map(categories.map((c, i) => [c.id, i]))
        const map = new Map<string, PublicService[]>()
        for (const s of services) {
          const key = s.categoryName
          const list = map.get(key) ?? []
          list.push(s)
          map.set(key, list)
        }
        for (const [, list] of map) {
          list.sort((a, b) => a.name.localeCompare(b.name, 'uk'))
        }
        const sortedCategories = [...categories].sort(
          (a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
        )
        const ordered = new Map<string, PublicService[]>()
        for (const c of sortedCategories) {
          const list = map.get(c.name)
          if (list?.length) {
            ordered.set(c.name, list)
          }
        }
        for (const [name, list] of map) {
          if (!ordered.has(name)) {
            ordered.set(name, list)
          }
        }
        setServicesByCategory(ordered)
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Не вдалося завантажити послуги.')
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [salonId])

  useEffect(() => {
    if (!selectedDate || !selectedEmployee || !selectedService || !Number.isFinite(salonId)) {
      return
    }
    let cancelled = false
    void (async () => {
      try {
        const list = await getTimeSlots(salonId, selectedDate, selectedEmployee.id, selectedService.id)
        if (!cancelled) {
          setSlots(list)
          setSelectedSlot(null)
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Не вдалося завантажити час.')
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [salonId, selectedDate, selectedEmployee, selectedService])

  const dateButtons = useMemo(() => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const out: { ymd: string; label: string }[] = []
    for (let i = 0; i <= 90; i++) {
      const d = addDays(today, i)
      const ymd = formatYmd(d)
      if (!availableSet.has(ymd)) {
        continue
      }
      const label = d.toLocaleDateString('uk-UA', { weekday: 'short', day: 'numeric', month: 'short' })
      out.push({ ymd, label })
    }
    return out
  }, [availableSet])

  const goNext = (): void => {
    setError(null)
    if (step === 1 && !selectedDate) {
      setError('Оберіть дату.')
      return
    }
    if (step === 2 && !selectedEmployee) {
      setError('Оберіть майстра.')
      return
    }
    if (step === 3 && !selectedService) {
      setError('Оберіть послугу.')
      return
    }
    if (step < 4) {
      setStep((s) => (s + 1) as WizardStep)
    }
  }

  const goBack = (): void => {
    setError(null)
    if (step === 1) {
      return
    }
    if (step === 2) {
      setSelectedEmployee(null)
      setEmployees([])
    }
    if (step === 3) {
      setSelectedService(null)
    }
    if (step === 4) {
      setSelectedSlot(null)
      setSlots([])
    }
    setStep((s) => (s - 1) as WizardStep)
  }

  const handleSubmit = async (): Promise<void> => {
    setError(null)
    if (!selectedDate || !selectedEmployee || !selectedService || !selectedSlot || !Number.isFinite(salonId)) {
      setError('Заповніть усі поля.')
      return
    }
    const fn = firstName.trim()
    const ln = lastName.trim()
    const ph = formatUaPhoneInput(phone)
    if (!fn || !ln || !isCompleteUaPhone(ph)) {
      setError('Вкажіть імʼя, прізвище та повний телефон у форматі +380 та 9 цифр.')
      return
    }

    setSubmitting(true)
    try {
      await createPublicAppointment(salonId, {
        firstName: fn,
        lastName: ln,
        phone: ph,
        employeeId: selectedEmployee.id,
        serviceId: selectedService.id,
        startDate: selectedSlot.startDate,
        endDate: selectedSlot.endDate,
      })
      const snapshot: BookingSuccessSnapshot = {
        salonId,
        startDate: selectedSlot.startDate,
        metaName,
        serviceName: selectedService?.name ?? null,
        savedAt: Date.now(),
      }
      persistSuccess(snapshot)
      setSuccessInfo(snapshot)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не вдалося створити запис.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!Number.isFinite(salonId) || salonId < 1) {
    return (
      <div className="public-booking">
        <div className="public-booking__inner">
          <div className="public-booking__card">
            <p>Некоректне посилання на салон.</p>
          </div>
        </div>
      </div>
    )
  }

  const startNewBooking = (): void => {
    clearStoredSuccess()
    setSuccessInfo(null)
    setStep(1)
    setSelectedDate(null)
    setSelectedEmployee(null)
    setSelectedService(null)
    setSelectedSlot(null)
    setSlots([])
    setFirstName('')
    setLastName('')
    setPhone('')
    setError(null)
  }

  if (successInfo) {
    return (
      <div className="public-booking">
        <div className="public-booking__inner">
          <div className="public-booking__card public-booking__thanks" role="status" aria-live="polite">
            <p className="public-booking__thanks-kicker">Дякуємо!</p>
            <h2 className="public-booking__thanks-title">Запис підтверджено</h2>
            <p className="public-booking__thanks-summary">
              Дякуємо, успішно записано на <strong>{formatConfirmationDate(successInfo.startDate)}</strong> о{' '}
              <strong>{formatConfirmationTime(successInfo.startDate)}</strong>
              {successInfo.metaName ? ` у салон «${successInfo.metaName}»` : ' у салон'}. До зустрічі!
            </p>
            {successInfo.serviceName ? (
              <p className="public-booking__thanks-detail">Послуга: {successInfo.serviceName}</p>
            ) : null}
            <p className="public-booking__thanks-note">
              За потреби адміністратор салону звʼяжеться з вами для підтвердження.
            </p>
            <button type="button" className="public-booking__btn public-booking__btn--primary" onClick={startNewBooking}>
              Новий запис
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="public-booking">
      <div className="public-booking__inner">
        <header className="public-booking__header">
          <h1>{metaName ?? 'Онлайн-запис'}</h1>
          <p>Оберіть дату, майстра, послугу та зручний час.</p>
        </header>

        <div className="public-booking__steps" aria-hidden>
          <span className={`public-booking__step-pill${step >= 1 ? ' is-active' : ''}${step > 1 ? ' is-done' : ''}`}>
            1. Дата
          </span>
          <span className={`public-booking__step-pill${step >= 2 ? ' is-active' : ''}${step > 2 ? ' is-done' : ''}`}>
            2. Майстер
          </span>
          <span className={`public-booking__step-pill${step >= 3 ? ' is-active' : ''}${step > 3 ? ' is-done' : ''}`}>
            3. Послуга
          </span>
          <span className={`public-booking__step-pill${step >= 4 ? ' is-active' : ''}`}>4. Час і контакт</span>
        </div>

        <div className="public-booking__card">
          {loading ? <p className="public-booking__loading">Завантаження…</p> : null}
          {error ? (
            <div className="public-booking__error" role="alert">
              {error}
            </div>
          ) : null}

          {!loading && step === 1 ? (
            <>
              <p style={{ marginTop: 0, fontSize: '0.9rem', color: '#555' }}>Доступні дні:</p>
              {dateButtons.length === 0 ? (
                <p>Немає вільних днів у цьому періоді. Спробуйте пізніше.</p>
              ) : (
                <div className="public-booking__grid-dates">
                  {dateButtons.map(({ ymd, label }) => (
                    <button
                      key={ymd}
                      type="button"
                      className={`public-booking__date-btn${selectedDate === ymd ? ' is-selected' : ''}`}
                      onClick={() => {
                        setSelectedDate(ymd)
                        setSelectedEmployee(null)
                        setSelectedService(null)
                        setSelectedSlot(null)
                        setError(null)
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : null}

          {!loading && step === 2 && selectedDate ? (
            <>
              <p style={{ marginTop: 0, fontSize: '0.9rem', color: '#555' }}>
                Майстри на {selectedDate}:
              </p>
              {employees.length === 0 ? (
                <p>Немає майстрів на цю дату.</p>
              ) : (
                employees.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    className={`public-booking__list-btn${selectedEmployee?.id === e.id ? ' is-selected' : ''}`}
                    onClick={() => {
                      setSelectedEmployee(e)
                      setSelectedService(null)
                      setSelectedSlot(null)
                      setError(null)
                    }}
                  >
                    {employeePhotoUrl(e.photoUrl) ? (
                      <img className="public-booking__avatar" src={employeePhotoUrl(e.photoUrl)!} alt="" />
                    ) : (
                      <div className="public-booking__avatar-placeholder" />
                    )}
                    <div>
                      <strong>{e.name}</strong>
                      <span>{e.jobTitle}</span>
                    </div>
                  </button>
                ))
              )}
            </>
          ) : null}

          {!loading && step === 3 ? (
            <>
              <p style={{ marginTop: 0, fontSize: '0.9rem', color: '#555' }}>Оберіть послугу:</p>
              {[...servicesByCategory.entries()].map(([categoryName, list]) => (
                <div key={categoryName}>
                  <div className="public-booking__category">{categoryName}</div>
                  {list.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`public-booking__list-btn${selectedService?.id === s.id ? ' is-selected' : ''}`}
                      onClick={() => {
                        setSelectedService(s)
                        setSelectedSlot(null)
                        setError(null)
                      }}
                    >
                      <div>
                        <strong>{s.name}</strong>
                        <span>
                          {s.durationMinutes} хв · від {s.priceFrom.toFixed(0)} грн
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              ))}
            </>
          ) : null}

          {!loading && step === 4 && selectedDate && selectedEmployee && selectedService ? (
            <>
              <p style={{ marginTop: 0, fontSize: '0.9rem', color: '#555' }}>
                Майстер: {selectedEmployee.name} · Послуга: {selectedService.name}
              </p>
              <p style={{ fontSize: '0.9rem', color: '#555' }}>Вільний час:</p>
              {slots.length === 0 ? (
                <p>Немає вільних вікон на цей день для обраної послуги.</p>
              ) : (
                <div className="public-booking__slots">
                  {slots.map((slot) => (
                    <button
                      key={slot.startDate}
                      type="button"
                      className={`public-booking__slot-btn${selectedSlot?.startDate === slot.startDate ? ' is-selected' : ''}`}
                      onClick={() => {
                        setSelectedSlot(slot)
                        setError(null)
                      }}
                    >
                      {formatSlotLabel(slot.startDate)}
                    </button>
                  ))}
                </div>
              )}

              <div className="public-booking__form">
                <label>
                  Імʼя
                  <input value={firstName} onChange={(ev) => setFirstName(ev.target.value)} autoComplete="given-name" />
                </label>
                <label>
                  Прізвище
                  <input value={lastName} onChange={(ev) => setLastName(ev.target.value)} autoComplete="family-name" />
                </label>
                <label>
                  Телефон
                  <input
                    type="tel"
                    inputMode="numeric"
                    placeholder="+380 XX XXX XX XX"
                    value={phone}
                    onChange={(ev) => setPhone(formatUaPhoneInput(ev.target.value))}
                    autoComplete="tel"
                  />
                </label>
              </div>
            </>
          ) : null}

          {!loading ? (
            <div className="public-booking__actions">
              {step > 1 ? (
                <button type="button" className="public-booking__btn public-booking__btn--ghost" onClick={goBack}>
                  Назад
                </button>
              ) : null}
              {step < 4 ? (
                <button type="button" className="public-booking__btn public-booking__btn--primary" onClick={goNext}>
                  Далі
                </button>
              ) : (
                <button
                  type="button"
                  className="public-booking__btn public-booking__btn--primary"
                  disabled={submitting || !selectedSlot}
                  onClick={() => void handleSubmit()}
                >
                  {submitting ? 'Запис…' : 'Записатись'}
                </button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
