interface ToolbarOption {
  id: number
  name: string
}

interface StatusOption {
  id: number
  name: string
}

interface ScheduleToolbarProps {
  selectedDate: string
  selectedEmployeeId: string
  selectedStatusId: string
  employeeOptions: ToolbarOption[]
  statusOptions: StatusOption[]
  onDateChange: (value: string) => void
  onEmployeeChange: (value: string) => void
  onStatusChange: (value: string) => void
  onPrevDay: () => void
  onNextDay: () => void
  onToday: () => void
  onCreateClick: () => void
}

export function ScheduleToolbar({
  selectedDate,
  selectedEmployeeId,
  selectedStatusId,
  employeeOptions,
  statusOptions,
  onDateChange,
  onEmployeeChange,
  onStatusChange,
  onPrevDay,
  onNextDay,
  onToday,
  onCreateClick,
}: ScheduleToolbarProps) {
  return (
    <header className="schedule-toolbar">
      <div className="schedule-toolbar__left">
        <button type="button" className="schedule-toolbar__primary" onClick={onCreateClick}>
          Новий запис
        </button>

        <div className="schedule-toolbar__sep" aria-hidden />

        <div className="schedule-toolbar__date-nav">
          <button type="button" className="schedule-toolbar__icon-btn" onClick={onPrevDay} aria-label="Попередній день">
            ‹
          </button>

          <label className="schedule-toolbar__date">
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => onDateChange(event.target.value)}
              aria-label="Дата"
            />
          </label>

          <button type="button" className="schedule-toolbar__icon-btn" onClick={onNextDay} aria-label="Наступний день">
            ›
          </button>

          <button type="button" className="schedule-toolbar__today" onClick={onToday}>
            Сьогодні
          </button>
        </div>
      </div>

      <div className="schedule-toolbar__right">
        <label>
          Майстер
          <select value={selectedEmployeeId} onChange={(event) => onEmployeeChange(event.target.value)}>
            <option value="all">Всі майстри</option>
            {employeeOptions.map((employee) => (
              <option key={employee.id} value={employee.id}>
                {employee.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Статус
          <select value={selectedStatusId} onChange={(event) => onStatusChange(event.target.value)}>
            <option value="all">Всі статуси</option>
            {statusOptions.map((status) => (
              <option key={status.id} value={status.id}>
                {status.name}
              </option>
            ))}
          </select>
        </label>
      </div>
    </header>
  )
}
