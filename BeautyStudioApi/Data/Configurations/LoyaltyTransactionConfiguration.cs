using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class LoyaltyTransactionConfiguration : IEntityTypeConfiguration<LoyaltyTransaction>
{
    public void Configure(EntityTypeBuilder<LoyaltyTransaction> builder)
    {
        builder.ToTable("LoyaltyTransactions");
        builder.HasKey(lt => lt.Id);

        builder.Property(lt => lt.CreatedAt)
            .IsRequired()
            .HasColumnType("datetime2");

        builder.Property(lt => lt.BonusDelta)
            .HasPrecision(10, 2);

        builder.Property(lt => lt.Reason)
            .IsRequired()
            .HasMaxLength(250);

        builder.HasOne(lt => lt.ClientLoyaltyAccount)
            .WithMany(la => la.Transactions)
            .HasForeignKey(lt => lt.ClientLoyaltyAccountId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(lt => new { lt.ClientLoyaltyAccountId, lt.CreatedAt });
    }
}
