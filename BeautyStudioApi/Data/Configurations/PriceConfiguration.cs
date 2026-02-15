using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class PriceConfiguration : IEntityTypeConfiguration<Price>
{
    public void Configure(EntityTypeBuilder<Price> builder)
    {
        builder.ToTable("Prices");

        builder.HasKey(p => p.Id);

        builder.Property(p => p.Value)
            .IsRequired()
            .HasPrecision(10, 2);

        builder.HasOne(p => p.Service)
            .WithMany(s => s.Prices)
            .HasForeignKey(p => p.ServiceId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(p => p.EmployeeType)
            .WithMany(et => et.Prices)
            .HasForeignKey(p => p.EmployeeTypeId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
