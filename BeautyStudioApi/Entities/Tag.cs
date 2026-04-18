namespace BeautyStudioApi.Entities;

public class Tag
{
    public int Id { get; set; }

    public string Name { get; set; } = null!;

    public ICollection<ClientTag> ClientTags { get; set; } = new List<ClientTag>();

    public ICollection<AppointmentTag> AppointmentTags { get; set; } = new List<AppointmentTag>();
}
