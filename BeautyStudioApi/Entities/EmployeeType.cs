namespace BeautyStudioApi.Entities;

public class EmployeeType
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public bool VisibleToClients { get; set; }

    public ICollection<Price> Prices { get; set; } = new List<Price>();
}
