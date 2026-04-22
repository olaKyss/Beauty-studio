namespace BeautyStudioApi.Entities;

public class Appointment
{
    public int Id { get; set; }

    public int ClientId { get; set; }

    public int EmployeeId { get; set; }

    public int ServiceId { get; set; }

    public DateTime StartDate { get; set; }

    public DateTime EndDate { get; set; }

    public int StatusId { get; set; }

    public DateTime CreatedAt { get; set; }

    public string? Note { get; set; }

    public decimal TotalAmount { get; set; }

    public decimal DiscountAmount { get; set; }

    public Client Client { get; set; } = null!;

    public Employee Employee { get; set; } = null!;

    public Service Service { get; set; } = null!;

    public AppointmentStatus Status { get; set; } = null!;

    public ICollection<AppointmentTag> AppointmentTags { get; set; } = new List<AppointmentTag>();

    public ICollection<AppointmentEquipment> AppointmentEquipmentItems { get; set; } = new List<AppointmentEquipment>();

    public ICollection<AppointmentServiceLine> ServiceLines { get; set; } = new List<AppointmentServiceLine>();

    public FiscalReceipt? FiscalReceipt { get; set; }
}
