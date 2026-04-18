using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class EquipmentConfiguration : IEntityTypeConfiguration<Equipment>
{
    public void Configure(EntityTypeBuilder<Equipment> builder)
    {
        builder.ToTable("Equipment");
        builder.HasKey(e => e.Id);

        builder.Property(e => e.Name)
            .IsRequired()
            .HasMaxLength(120);

        builder.HasIndex(e => e.Name)
            .IsUnique();

        builder.HasData(
            new Equipment { Id = 1, Name = "Лампа" },
            new Equipment { Id = 2, Name = "Фрезер" },
            new Equipment { Id = 3, Name = "Пінцет" });
    }
}
