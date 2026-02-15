using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class AppointmentStatusConfiguration : IEntityTypeConfiguration<AppointmentStatus>
{
    public void Configure(EntityTypeBuilder<AppointmentStatus> builder)
    {
        builder.ToTable("AppointmentStatuses");

        builder.HasKey(s => s.Id);

        builder.Property(s => s.Name)
            .IsRequired()
            .HasMaxLength(50);

        builder.HasData(
            new AppointmentStatus { Id = 1, Name = "Новий" },
            new AppointmentStatus { Id = 2, Name = "Підтверджений" },
            new AppointmentStatus { Id = 3, Name = "Прийшов" },
            new AppointmentStatus { Id = 4, Name = "Виконано" },
            new AppointmentStatus { Id = 5, Name = "Скасовано" }
        );
    }
}
