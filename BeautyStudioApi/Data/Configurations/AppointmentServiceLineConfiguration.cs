using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class AppointmentServiceLineConfiguration : IEntityTypeConfiguration<AppointmentServiceLine>
{
    public void Configure(EntityTypeBuilder<AppointmentServiceLine> builder)
    {
        builder.ToTable("AppointmentServiceLines");

        builder.HasKey(x => x.Id);

        builder.Property(x => x.Quantity)
            .IsRequired();

        builder.Property(x => x.UnitPrice)
            .HasPrecision(10, 2);

        builder.Property(x => x.DurationMinutes)
            .IsRequired();

        builder.HasOne(x => x.Appointment)
            .WithMany(a => a.ServiceLines)
            .HasForeignKey(x => x.AppointmentId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(x => x.Service)
            .WithMany()
            .HasForeignKey(x => x.ServiceId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
