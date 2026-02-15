namespace BeautyStudioApi.Entities;

public class Service
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public string? Description { get; set; }

    public int DurationMinutes { get; set; }

    public int ServiceCategoryId { get; set; }

    public ServiceCategory ServiceCategory { get; set; } = null!;

    public ICollection<Price> Prices { get; set; } = new List<Price>();

    public ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();
}
