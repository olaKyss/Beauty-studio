namespace BeautyStudioApi.Entities;

public class ClientLoyaltyAccount
{
    public int Id { get; set; }

    public int ClientId { get; set; }

    public string TierName { get; set; } = "Standard";

    public int PointsBalance { get; set; }

    public decimal BonusBalance { get; set; }

    public DateTime? LastAccrualDate { get; set; }

    public DateTime? LastRedemptionDate { get; set; }

    public Client Client { get; set; } = null!;

    public ICollection<LoyaltyTransaction> Transactions { get; set; } = new List<LoyaltyTransaction>();
}
