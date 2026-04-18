/** Shorten stack traces / SQL dumps from API error responses for UI. */
export function formatApiError(raw: unknown): string {
  if (raw instanceof Error) {
    return shortenMessage(raw.message)
  }
  if (typeof raw === 'string') {
    return shortenMessage(raw)
  }
  return 'Невідома помилка'
}

function shortenMessage(text: string): string {
  const t = text.trim()
  if (!t) {
    return 'Помилка запиту'
  }
  if (t.includes('Invalid object name') || t.includes('Invalid column name')) {
    return 'Помилка бази даних. Перезапустіть API і переконайтесь, що застосовано міграції (dotnet ef database update).'
  }
  if (
    t.includes('REFERENCE constraint') ||
    t.includes('FOREIGN KEY constraint') ||
    t.includes('conflicted with the')
  ) {
    return 'Операція неможлива: у базі є пов’язані записи, або схема не відповідає коду. Спробуйте ще раз після оновлення сторінки; якщо ні — перевірте міграції (dotnet ef database update).'
  }
  if (t.includes('SqlException') || t.includes('Microsoft.Data.SqlClient')) {
    return 'Помилка бази даних. Перезапустіть API і переконайтесь, що застосовано міграції (dotnet ef database update).'
  }
  const firstLine = t.split(/\r?\n/).find((line) => line.trim().length > 0) ?? t
  const cleaned = firstLine.replace(/^"|"$/g, '').trim()
  return cleaned.length > 280 ? `${cleaned.slice(0, 280)}…` : cleaned
}
