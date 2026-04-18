namespace BeautyStudioApi.Entities;

public class ClientTag
{
    public int ClientId { get; set; }

    public int TagId { get; set; }

    public Client Client { get; set; } = null!;

    public Tag Tag { get; set; } = null!;
}
