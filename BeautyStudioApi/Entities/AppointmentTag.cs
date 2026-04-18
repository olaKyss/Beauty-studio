namespace BeautyStudioApi.Entities;

public class AppointmentTag
{
    public int AppointmentId { get; set; }

    public int TagId { get; set; }

    public Appointment Appointment { get; set; } = null!;

    public Tag Tag { get; set; } = null!;
}
