namespace BeautyStudioApi.Entities;

public class Employee
{
    public int Id { get; set; }

    public int UserId { get; set; }

    public int SalonId { get; set; }

    public int EmployeeTypeId { get; set; }

    public User User { get; set; } = null!;

    public Salon Salon { get; set; } = null!;

    public EmployeeType EmployeeType { get; set; } = null!;

    public ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();

    public ICollection<Schedule> Schedules { get; set; } = new List<Schedule>();
}
