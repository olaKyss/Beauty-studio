using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace BeautyStudioApi.Data.Configurations;

public class TagConfiguration : IEntityTypeConfiguration<Tag>
{
    public void Configure(EntityTypeBuilder<Tag> builder)
    {
        builder.ToTable("Tags");
        builder.HasKey(t => t.Id);

        builder.Property(t => t.Name)
            .IsRequired()
            .HasMaxLength(80);

        builder.HasIndex(t => t.Name)
            .IsUnique();

        builder.HasData(
            new Tag { Id = 1, Name = "Новий" },
            new Tag { Id = 2, Name = "VIP" },
            new Tag { Id = 3, Name = "Повернення" });
    }
}
