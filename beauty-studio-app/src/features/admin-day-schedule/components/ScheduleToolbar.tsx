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
      <div className="schedule-toolbar__title">
        <h1>Адмін - Розклад на день</h1>
        <p>Календар записів по майстрах: час, статуси та швидке керування.</p>
      </div>

      <div className="schedule-toolbar__actions">
        <div className="schedule-toolbar__date-nav">
          <button type="button" onClick={onPrevDay}>
            ←
          </button>
          <label>
            Дата
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => onDateChange(event.target.value)}
            />
          </label>
          <button type="button" onClick={onNextDay}>
            →
          </button>
          <button type="button" onClick={onToday}>
            Сьогодні
          </button>
        </div>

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

        <button type="button" onClick={onCreateClick}>
          Новий запис
        </button>
      </div>
    </header>
  )
}
