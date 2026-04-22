export type ModalType = 'create' | 'edit' | null

export interface TagViewModel {
  id: number
  name: string
}

export interface AppointmentEquipmentItem {
  equipmentId: number
  equipmentName: string
  quantity: number
}

export interface FiscalReceiptInfo {
  receiptNumber: string
  fiscalNumber: string
  paymentMethod: string
  totalAmount: number
  issuedAt: string
  isFiscalized: boolean
}

export interface AppointmentServiceLineItem {
  serviceId: number
  serviceName: string
  quantity: number
  unitPrice: number
  durationMinutes: number
  lineTotal: number
}

export interface AppointmentViewModel {
  id: number
  clientId: number
  clientName: string
  clientPhone?: string | null
  employeeId: number
  employeeName: string
  serviceId: number
  serviceName: string
  /** Відсутнє у старих відповідях API — трактуємо як одну послугу за serviceId. */
  serviceLines?: AppointmentServiceLineItem[]
  startDate: string
  endDate: string
  statusId: number
  statusName: string
  note: string | null
  tags: TagViewModel[]
  equipment: AppointmentEquipmentItem[]
  totalAmount: number
  discountAmount: number
  finalAmount: number
  fiscalReceipt: FiscalReceiptInfo | null
}

export interface DayWorkWindow {
  id: number
  employeeId: number
  employeeName: string
  workDate: string
  startTime: string
  endTime: string
}

export interface AppointmentServiceLineDraft {
  serviceId: number
  quantity: number
}

export interface AppointmentDraft {
  clientId: number | null
  employeeId: number
  /** Дублює першу позицію serviceLines (вимога API). */
  serviceId: number
  serviceLines: AppointmentServiceLineDraft[]
  startDate: string
  endDate: string
  statusId: number
  note: string
  tagIds: number[]
  equipment: Array<{
    equipmentId: number
    quantity: number
  }>
  discountAmount: number
  totalAmount: number
  fiscalReceipt: {
    receiptNumber: string
    fiscalNumber: string
    paymentMethod: string
    totalAmount: number
    issuedAt: string
    isFiscalized: boolean
  } | null
}

export interface ClientAppointmentItem {
  id: number
  startDate: string
  endDate: string
  serviceName: string
  employeeName: string
  statusName: string
  totalAmount: number
  note: string | null
}

export interface ClientSaleItem {
  id: number
  saleDate: string
  title: string
  amount: number
}

export interface ClientSalesAggregates {
  appointmentsCount: number
  salesCount: number
  totalPaid: number
  averageCheck: number
}

export interface ClientHistoryAggregates {
  firstVisitDate: string | null
  lastVisitDate: string | null
  favoriteServiceName: string | null
  favoriteEmployeeName: string | null
}

export interface ClientLoyaltySnapshot {
  tierName: string
  pointsBalance: number
  bonusBalance: number
  lastAccrualDate: string | null
  lastRedemptionDate: string | null
}

export interface ClientLoyaltyTransactionItem {
  id: number
  createdAt: string
  pointsDelta: number
  bonusDelta: number
  reason: string
}

export interface ClientQuickView {
  id: number
  firstName: string
  lastName: string
  phone: string | null
  note: string | null
  referralSource: string | null
  birthDate: string | null
  tags: TagViewModel[]
  balance: number
  salesAggregates: ClientSalesAggregates
  historyAggregates: ClientHistoryAggregates
  loyalty: ClientLoyaltySnapshot
  loyaltyTransactions: ClientLoyaltyTransactionItem[]
  latestAppointments: ClientAppointmentItem[]
  latestSales: ClientSaleItem[]
}

export interface AppointmentStatusOption {
  id: number
  name: string
}
