import type { AppointmentDraft, AppointmentStatusOption } from '../types'

interface CreateEditAppointmentModalProps {
  mode: 'create' | 'edit'
  draft: AppointmentDraft
  statusOptions: AppointmentStatusOption[]
  onChange: (draft: AppointmentDraft) => void
  onClose: () => void
  onSave: () => void
  isSaving: boolean
}

export function CreateEditAppointmentModal({
  mode,
  draft,
  statusOptions,
  onChange,
  onClose,
  onSave,
  isSaving,
}: CreateEditAppointmentModalProps) {
  const title = mode === 'create' ? 'Новий запис' : 'Редагування запису'

  return (
    <div className="modal-backdrop">
      <section className="modal">
        <header className="modal__header">
          <h2>{title}</h2>
          <button type="button" onClick={onClose}>
            Закрити
          </button>
        </header>

        <div className="modal__grid">
          <label>
            Client ID
            <input
              type="number"
              value={draft.clientId}
              min={1}
              onChange={(event) => onChange({ ...draft, clientId: Number(event.target.value) })}
            />
            <small>Тимчасово вводиться вручну, поки немає пошуку клієнтів.</small>
          </label>

          <label>
            Employee ID
            <input
              type="number"
              value={draft.employeeId}
              min={1}
              onChange={(event) => onChange({ ...draft, employeeId: Number(event.target.value) })}
            />
            <small>Використай ID майстра з наявного розкладу на день.</small>
          </label>

          <label>
            Service ID
            <input
              type="number"
              value={draft.serviceId}
              min={1}
              onChange={(event) => onChange({ ...draft, serviceId: Number(event.target.value) })}
            />
            <small>Поки що поле працює через ручний ввод ID послуги.</small>
          </label>

          <label>
            Початок
            <input
              type="datetime-local"
              value={draft.startDate}
              onChange={(event) => onChange({ ...draft, startDate: event.target.value })}
            />
          </label>

          <label>
            Кінець
            <input
              type="datetime-local"
              value={draft.endDate}
              onChange={(event) => onChange({ ...draft, endDate: event.target.value })}
            />
          </label>

          <label>
            Статус
            <select
              value={draft.statusId}
              onChange={(event) => onChange({ ...draft, statusId: Number(event.target.value) })}
            >
              {statusOptions.map((status) => (
                <option key={status.id} value={status.id}>
                  {status.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="modal__note">
          Примітка
          <textarea
            value={draft.note}
            rows={4}
            onChange={(event) => onChange({ ...draft, note: event.target.value })}
          />
        </label>

        <footer className="modal__footer">
          <button type="button" onClick={onClose}>
            Скасувати
          </button>
          <button type="button" onClick={onSave} disabled={isSaving}>
            {isSaving ? 'Збереження...' : 'Зберегти'}
          </button>
        </footer>
      </section>
    </div>
  )
}
