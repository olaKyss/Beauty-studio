namespace BeautyStudioApi.Entities;

public class Equipment
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public ICollection<AppointmentEquipment> AppointmentEquipmentItems { get; set; } = new List<AppointmentEquipment>();
}
