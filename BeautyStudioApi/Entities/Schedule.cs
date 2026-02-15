namespace BeautyStudioApi.Entities;

public class Schedule
{
    public int Id { get; set; }

    public int EmployeeId { get; set; }

    public DateOnly WorkDate { get; set; }

    public TimeOnly StartTime { get; set; }

    public TimeOnly EndTime { get; set; }

    public Employee Employee { get; set; } = null!;
}
