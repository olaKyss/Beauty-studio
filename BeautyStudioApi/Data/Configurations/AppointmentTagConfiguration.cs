using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class AppointmentTagConfiguration : IEntityTypeConfiguration<AppointmentTag>
{
    public void Configure(EntityTypeBuilder<AppointmentTag> builder)
    {
        builder.ToTable("AppointmentTags");
        builder.HasKey(at => new { at.AppointmentId, at.TagId });

        builder.HasOne(at => at.Appointment)
            .WithMany(a => a.AppointmentTags)
            .HasForeignKey(at => at.AppointmentId)
            .OnDelete(DeleteBehavior.Cascade);

        builder.HasOne(at => at.Tag)
            .WithMany(t => t.AppointmentTags)
            .HasForeignKey(at => at.TagId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
