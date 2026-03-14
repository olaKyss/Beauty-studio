interface EmptyDayStateProps {
  onCreate: () => void
}

export function EmptyDayState({ onCreate }: EmptyDayStateProps) {
  return (
    <section className="empty-day-state">
      <h2>На обрану дату записів немає</h2>
      <p>Створи перший запис, щоб заповнити розклад на день.</p>
      <button type="button" onClick={onCreate}>
        Створити запис
      </button>
    </section>
  )
}
