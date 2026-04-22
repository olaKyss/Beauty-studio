import type { AppointmentViewModel } from './types'

/** Фактична вартість рядка запису (після знижки). */
export function appointmentLineTotal(
  a: Pick<AppointmentViewModel, 'finalAmount' | 'totalAmount' | 'discountAmount'>,
): number {
  const line = a.finalAmount ?? a.totalAmount - a.discountAmount
  return Math.max(0, line)
}
