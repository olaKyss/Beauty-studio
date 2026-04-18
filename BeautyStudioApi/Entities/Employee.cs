using BeautyStudioApi.Enums;

namespace BeautyStudioApi.Entities;

public class Employee
{
    public int Id { get; set; }

    public int? UserId { get; set; }

    public int SalonId { get; set; }

    /// <summary>
    /// Free-text job title shown to clients (e.g. майстер бровист). Permissions use <see cref="StaffKind"/>.
    /// </summary>
    public string JobTitle { get; set; } = null!;

    /// <summary>
    /// Salon staff role: admin (manages salon) vs master (client-facing).
    /// </summary>
    public StaffKind StaffKind { get; set; }

    /// <summary>
    /// When true, staff appears in booking UI and can receive appointments.
    /// </summary>
    public bool IsBookable { get; set; } = true;

    public string FirstName { get; set; } = null!;

    public string LastName { get; set; } = null!;

    public string? Phone { get; set; }

    public string? WorkEmail { get; set; }

    public string? PhotoUrl { get; set; }

    public User? User { get; set; }

    public Salon Salon { get; set; } = null!;

    public ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();

    public ICollection<Schedule> Schedules { get; set; } = new List<Schedule>();
}
