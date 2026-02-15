namespace BeautyStudioApi.Entities;

public class Employee
{
    public int Id { get; set; }

    public string FirstName { get; set; } = null!;

    public string LastName { get; set; } = null!;

    public int EmployeeTypeId { get; set; }

    public EmployeeType EmployeeType { get; set; } = null!;

    public ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();

    public ICollection<Schedule> Schedules { get; set; } = new List<Schedule>();
}
