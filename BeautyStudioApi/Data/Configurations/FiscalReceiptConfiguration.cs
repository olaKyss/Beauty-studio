using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class FiscalReceiptConfiguration : IEntityTypeConfiguration<FiscalReceipt>
{
    public void Configure(EntityTypeBuilder<FiscalReceipt> builder)
    {
        builder.ToTable("FiscalReceipts");
        builder.HasKey(fr => fr.Id);

        builder.Property(fr => fr.ReceiptNumber)
            .IsRequired()
            .HasMaxLength(50);

        builder.Property(fr => fr.FiscalNumber)
            .IsRequired()
            .HasMaxLength(50);

        builder.Property(fr => fr.PaymentMethod)
            .IsRequired()
            .HasMaxLength(30);

        builder.Property(fr => fr.TotalAmount)
            .HasPrecision(10, 2);

        builder.Property(fr => fr.IssuedAt)
            .IsRequired()
            .HasColumnType("datetime2");

        builder.HasOne(fr => fr.Appointment)
            .WithOne(a => a.FiscalReceipt)
            .HasForeignKey<FiscalReceipt>(fr => fr.AppointmentId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasIndex(fr => fr.AppointmentId)
            .IsUnique();
    }
}
