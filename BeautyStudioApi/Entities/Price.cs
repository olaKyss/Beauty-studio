namespace BeautyStudioApi.Entities;

public class Price
{
    public int Id { get; set; }

    public int ServiceId { get; set; }

    public int EmployeeTypeId { get; set; }

    public decimal Value { get; set; }

    public Service Service { get; set; } = null!;

    public EmployeeType EmployeeType { get; set; } = null!;
}
