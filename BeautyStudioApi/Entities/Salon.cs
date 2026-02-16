namespace BeautyStudioApi.Entities;

public class Salon
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public int OwnerId { get; set; }

    public User Owner { get; set; } = null!;

    public ICollection<Employee> Employees { get; set; } = new List<Employee>();
}
