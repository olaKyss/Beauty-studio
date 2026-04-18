using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class AppointmentEquipmentConfiguration : IEntityTypeConfiguration<AppointmentEquipment>
{
    public void Configure(EntityTypeBuilder<AppointmentEquipment> builder)
    {
        builder.ToTable("AppointmentEquipment");
        builder.HasKey(ae => new { ae.AppointmentId, ae.EquipmentId });

        builder.Property(ae => ae.Quantity)
            .IsRequired()
            .HasDefaultValue(1);

        builder.HasOne(ae => ae.Appointment)
            .WithMany(a => a.AppointmentEquipmentItems)
            .HasForeignKey(ae => ae.AppointmentId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(ae => ae.Equipment)
            .WithMany(e => e.AppointmentEquipmentItems)
            .HasForeignKey(ae => ae.EquipmentId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
