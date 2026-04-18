namespace BeautyStudioApi.Entities;

public class FiscalReceipt
{
    public int Id { get; set; }

    public int AppointmentId { get; set; }

    public string ReceiptNumber { get; set; } = null!;

    public string FiscalNumber { get; set; } = null!;

    public string PaymentMethod { get; set; } = null!;

    public decimal TotalAmount { get; set; }

    public DateTime IssuedAt { get; set; }

    public bool IsFiscalized { get; set; }

    public Appointment Appointment { get; set; } = null!;
}
