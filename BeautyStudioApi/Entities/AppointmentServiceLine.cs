namespace BeautyStudioApi.Entities;

public class AppointmentServiceLine
{
    public int Id { get; set; }

    public int AppointmentId { get; set; }

    public int ServiceId { get; set; }

    public int Quantity { get; set; }

    /// <summary>Ціна за одиницю на момент запису.</summary>
    public decimal UnitPrice { get; set; }

    public int DurationMinutes { get; set; }

    public int SortOrder { get; set; }

    public Appointment Appointment { get; set; } = null!;

    public Service Service { get; set; } = null!;
}
