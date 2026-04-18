namespace BeautyStudioApi.Entities;

public class Client
{
    public int Id { get; set; }

    public string FirstName { get; set; } = null!;

    public string LastName { get; set; } = null!;

    public string? Phone { get; set; }

    public DateOnly? BirthDate { get; set; }

    public string? ReferralSource { get; set; }

    public string? Note { get; set; }

    public ICollection<Appointment> Appointments { get; set; } = new List<Appointment>();

    public ICollection<ClientTag> ClientTags { get; set; } = new List<ClientTag>();

    public ClientLoyaltyAccount? LoyaltyAccount { get; set; }
}
