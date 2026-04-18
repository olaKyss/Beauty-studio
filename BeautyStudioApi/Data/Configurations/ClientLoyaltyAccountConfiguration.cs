using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class ClientLoyaltyAccountConfiguration : IEntityTypeConfiguration<ClientLoyaltyAccount>
{
    public void Configure(EntityTypeBuilder<ClientLoyaltyAccount> builder)
    {
        builder.ToTable("ClientLoyaltyAccounts");
        builder.HasKey(la => la.Id);

        builder.Property(la => la.TierName)
            .IsRequired()
            .HasMaxLength(40)
            .HasDefaultValue("Standard");

        builder.Property(la => la.BonusBalance)
            .HasPrecision(10, 2);

        builder.Property(la => la.LastAccrualDate)
            .HasColumnType("datetime2");

        builder.Property(la => la.LastRedemptionDate)
            .HasColumnType("datetime2");

        builder.HasOne(la => la.Client)
            .WithOne(c => c.LoyaltyAccount)
            .HasForeignKey<ClientLoyaltyAccount>(la => la.ClientId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(la => la.ClientId)
            .IsUnique();
    }
}
