namespace BeautyStudioApi.Features.Appointments;

public sealed record CreateOrUpdateAppointmentRequest(
    int ClientId,
    int EmployeeId,
    int ServiceId,
    DateTime StartDate,
    DateTime EndDate,
    int StatusId,
    string? Note,
    decimal? TotalAmount,
    decimal? DiscountAmount,
    IReadOnlyList<int>? TagIds,
    IReadOnlyList<AppointmentEquipmentRequest>? Equipment,
    FiscalReceiptRequest? FiscalReceipt,
    IReadOnlyList<AppointmentServiceLineRequest>? ServiceLines);

public sealed record AppointmentServiceLineRequest(int ServiceId, int Quantity);

public sealed record AppointmentEquipmentRequest(int EquipmentId, int Quantity);

public sealed record FiscalReceiptRequest(
    string ReceiptNumber,
    string FiscalNumber,
    string PaymentMethod,
    decimal TotalAmount,
    DateTime IssuedAt,
    bool IsFiscalized);
