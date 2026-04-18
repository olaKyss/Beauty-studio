namespace BeautyStudioApi.Entities;

public class LoyaltyTransaction
{
    public int Id { get; set; }

    public int ClientLoyaltyAccountId { get; set; }

    public DateTime CreatedAt { get; set; }

    public int PointsDelta { get; set; }

    public decimal BonusDelta { get; set; }

    public string Reason { get; set; } = null!;

    public ClientLoyaltyAccount ClientLoyaltyAccount { get; set; } = null!;
}
