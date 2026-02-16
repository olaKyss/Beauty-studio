using BeautyStudioApi.Enums;

namespace BeautyStudioApi.Entities;

public class User
{
    public int Id { get; set; }

    public string FirstName { get; set; } = null!;

    public string LastName { get; set; } = null!;

    public string Email { get; set; } = null!;

    public string PasswordHash { get; set; } = null!;

    public UserRole Role { get; set; }

    public ICollection<Salon> OwnedSalons { get; set; } = new List<Salon>();

    public ICollection<Employee> Employees { get; set; } = new List<Employee>();
}
