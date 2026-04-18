namespace BeautyStudioApi.Entities;

public class AppointmentEquipment
{
    public int AppointmentId { get; set; }

    public int EquipmentId { get; set; }

    public int Quantity { get; set; }

    public Appointment Appointment { get; set; } = null!;

    public Equipment Equipment { get; set; } = null!;
}
