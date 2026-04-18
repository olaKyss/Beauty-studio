import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { employeePhotoUrl } from '../employees/api'
import { getBookableEmployeesLookup, getSchedulesRange, toggleScheduleDay, type BookableEmployeeLookup } from './api'
import type { DayWorkWindow } from '../admin-day-schedule/types'
import './workSchedule.css'

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10)
}

function addDays(dateIso: string, days: number): string {
  const date = new Date(`${dateIso}T12:00:00`)
  date.setDate(date.getDate() + days)
  return date.toISOString().slice(0, 10)
}

function enumerateDatesInclusive(fromIso: string, toIso: string): string[] {
  const out: string[] = []
  const cur = new Date(`${fromIso}T12:00:00`)
  const end = new Date(`${toIso}T12:00:00`)
  if (cur > end) {
    return out
  }
  while (cur <= end) {
    out.push(cur.toISOString().slice(0, 10))
    cur.setDate(cur.getDate() + 1)
  }
  return out
}

const UK_WEEKDAYS = ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
const UK_MONTHS = ['січ', 'лют', 'бер', 'квіт', 'трав', 'черв', 'лип', 'серп', 'вер', 'жовт', 'лист', 'груд']

function formatColumnHeader(isoDate: string): { dow: string; rest: string } {
  const d = new Date(`${isoDate}T12:00:00`)
  const dow = UK_WEEKDAYS[d.getDay()]
  const day = d.getDate()
  const month = UK_MONTHS[d.getMonth()]
  return { dow, rest: `${day} ${month}` }
}

function employeeDisplayName(e: BookableEmployeeLookup): string {
  return `${e.firstName} ${e.lastName}`.trim()
}

function initials(e: BookableEmployeeLookup): string {
  const a = e.firstName.trim().charAt(0)
  const b = e.lastName.trim().charAt(0)
  return `${a}${b}`.toUpperCase() || '?'
}

function formatCellTimes(windows: DayWorkWindow[]): string {
  const sorted = [...windows].sort((a, b) => a.startTime.localeCompare(b.startTime))
  return sorted.map((w) => `${w.startTime} – ${w.endTime}`).join('\n')
}

export function WorkSchedulePage() {
  const [fromDate, setFromDate] = useState<string>(() => todayIsoDate())
  const [toDate, setToDate] = useState<string>(() => addDays(todayIsoDate(), 13))
  const [employees, setEmployees] = useState<BookableEmployeeLookup[]>([])
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set())
  const [rangeSchedules, setRangeSchedules] = useState<DayWorkWindow[]>([])
  const [appointmentCounts, setAppointmentCounts] = useState<
    Array<{ employeeId: number; workDate: string; count: number }>
  >([])
  const [hasLoadedGrid, setHasLoadedGrid] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [listLoading, setListLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [togglingKey, setTogglingKey] = useState<string | null>(null)

  const fromDateRef = useRef(fromDate)
  const toDateRef = useRef(toDate)
  const selectedIdsRef = useRef(selectedIds)
  useEffect(() => {
    fromDateRef.current = fromDate
    toDateRef.current = toDate
    selectedIdsRef.current = selectedIds
  }, [fromDate, toDate, selectedIds])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const list = await getBookableEmployeesLookup()
        if (cancelled) {
          return
        }
        setEmployees(list)
      } catch {
        if (!cancelled) {
          setEmployees([])
          setError('Не вдалося завантажити список співробітників.')
        }
      } finally {
        if (!cancelled) {
          setListLoading(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const selectedEmployees = useMemo(() => {
    return employees.filter((e) => selectedIds.has(e.id)).sort((a, b) => employeeDisplayName(a).localeCompare(employeeDisplayName(b)))
  }, [employees, selectedIds])

  const dates = useMemo(() => enumerateDatesInclusive(fromDate, toDate), [fromDate, toDate])

  const schedulesByCell = useMemo(() => {
    const map = new Map<string, DayWorkWindow[]>()
    for (const s of rangeSchedules) {
      const key = `${s.employeeId}|${s.workDate}`
      const list = map.get(key) ?? []
      list.push(s)
      map.set(key, list)
    }
    return map
  }, [rangeSchedules])

  const countsByCell = useMemo(() => {
    const map = new Map<string, number>()
    for (const c of appointmentCounts) {
      map.set(`${c.employeeId}|${c.workDate}`, c.count)
    }
    return map
  }, [appointmentCounts])

  const loadRange = useCallback(async () => {
    const ids = [...selectedIds]
    if (ids.length === 0) {
      setError('Оберіть хоча б одного майстра.')
      return
    }
    if (fromDate > toDate) {
      setError('Дата «до» має бути не раніше за «від».')
      return
    }
    setError(null)
    setIsLoading(true)
    try {
      const data = await getSchedulesRange(fromDate, toDate, ids)
      setRangeSchedules(data.schedules)
      setAppointmentCounts(data.appointmentCounts)
      setHasLoadedGrid(true)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Не вдалося завантажити графік.'
      setError(message)
    } finally {
      setIsLoading(false)
    }
  }, [fromDate, toDate, selectedIds])

  const toggleEmployee = (id: number): void => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const shiftRange = (delta: number): void => {
    const span = dates.length
    if (span === 0) {
      return
    }
    setFromDate((f) => addDays(f, delta))
    setToDate((t) => addDays(t, delta))
  }

  const handleCellToggle = async (employeeId: number, workDate: string): Promise<void> => {
    const key = `${employeeId}|${workDate}`
    const windows = schedulesByCell.get(key) ?? []
    const isWorking = windows.length > 0
    const next = !isWorking
    setTogglingKey(key)
    setError(null)
    try {
      await toggleScheduleDay({ employeeId, workDate, isWorking: next })
      const ids = [...selectedIdsRef.current]
      if (ids.length === 0) {
        return
      }
      const data = await getSchedulesRange(fromDateRef.current, toDateRef.current, ids)
      setRangeSchedules(data.schedules)
      setAppointmentCounts(data.appointmentCounts)
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Не вдалося оновити графік.'
      setError(message)
    } finally {
      setTogglingKey(null)
    }
  }

  return (
    <section className="admin-content">
      <header className="admin-content__topbar">
        <h2>Графік роботи майстрів</h2>
      </header>

      <div className="work-schedule-page">
        <div className="work-schedule-page__intro">
          <h1>Планування змін</h1>
          <p>
            Оберіть майстрів і період — зміни зберігаються зразу в одній базі з календарем записів, тому записи можна
            створювати лише в межах робочих вікон.
          </p>
        </div>

        <div className="work-schedule-filters">
          <div className="work-schedule-filters__dates">
            <div className="work-schedule-filters__nav">
              <button type="button" onClick={() => shiftRange(-7)} title="Попередній період">
                ←
              </button>
              <button type="button" onClick={() => shiftRange(7)} title="Наступний період">
                →
              </button>
            </div>
            <label>
              Від
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </label>
            <label>
              До
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </label>
          </div>

          <div className="work-schedule-employees">
            <div className="work-schedule-employees__label">Майстри (можна кілька)</div>
            <div className="work-schedule-employees__list">
              {listLoading ? (
                <span>Завантаження...</span>
              ) : employees.length === 0 ? (
                <span>Немає доступних майстрів для запису.</span>
              ) : (
                employees.map((e) => (
                  <label key={e.id} className="work-schedule-employees__row">
                    <input type="checkbox" checked={selectedIds.has(e.id)} onChange={() => toggleEmployee(e.id)} />
                    <span>{employeeDisplayName(e)}</span>
                  </label>
                ))
              )}
            </div>
          </div>

          <button type="button" className="work-schedule-filters__primary" onClick={() => void loadRange()} disabled={isLoading}>
            {isLoading ? 'Завантаження…' : 'Показати графік'}
          </button>
        </div>

        {error ? <div className="work-schedule-page__error">{error}</div> : null}

        {hasLoadedGrid && selectedEmployees.length > 0 && dates.length > 0 ? (
          <div className="work-schedule-grid-wrap">
            <table className="work-schedule-grid">
              <thead>
                <tr>
                  <th className="work-schedule-grid__corner">Майстер</th>
                  {dates.map((d) => {
                    const { dow, rest } = formatColumnHeader(d)
                    return (
                      <th key={d}>
                        <div className="work-schedule-grid__dow">{dow}</div>
                        <div>{rest}</div>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {selectedEmployees.map((emp) => (
                  <tr key={emp.id}>
                    <th scope="row">
                      <div className="work-schedule-grid__person">
                        {employeePhotoUrl(emp.photoUrl) ? (
                          <img className="work-schedule-grid__avatar" src={employeePhotoUrl(emp.photoUrl)!} alt="" />
                        ) : (
                          <div className="work-schedule-grid__avatar work-schedule-grid__avatar--placeholder" aria-hidden>
                            {initials(emp)}
                          </div>
                        )}
                        <span>{employeeDisplayName(emp)}</span>
                      </div>
                    </th>
                    {dates.map((d) => {
                      const key = `${emp.id}|${d}`
                      const windows = schedulesByCell.get(key) ?? []
                      const working = windows.length > 0
                      const count = countsByCell.get(key) ?? 0
                      const busy = togglingKey === key
                      return (
                        <td key={key}>
                          <div
                            className={`work-schedule-cell ${working ? 'work-schedule-cell--on' : 'work-schedule-cell--off'}`}
                          >
                            {working ? (
                              <>
                                <div className="work-schedule-cell__times">{formatCellTimes(windows)}</div>
                                {count > 0 ? <div className="work-schedule-cell__badge">{count}</div> : null}
                                <button
                                  type="button"
                                  className="work-schedule-cell__toggle work-schedule-cell__toggle--remove"
                                  title="Зняти зміну (вихідний)"
                                  disabled={busy}
                                  onClick={() => void handleCellToggle(emp.id, d)}
                                >
                                  ✓
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="work-schedule-cell__toggle"
                                  title="Додати робочу зміну (10:00–20:00)"
                                  disabled={busy}
                                  onClick={() => void handleCellToggle(emp.id, d)}
                                >
                                  +
                                </button>
                                <div className="work-schedule-cell__hint">Вихідний</div>
                              </>
                            )}
                          </div>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {!isLoading && hasLoadedGrid && selectedEmployees.length === 0 ? (
          <div className="work-schedule-page__empty">Оберіть майстрів і натисніть «Показати графік».</div>
        ) : null}
      </div>
    </section>
  )
}
