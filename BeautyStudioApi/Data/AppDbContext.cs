using System.Reflection;
using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
    {
    }

    public DbSet<User> Users => Set<User>();
    public DbSet<Salon> Salons => Set<Salon>();
    public DbSet<ServiceCategory> ServiceCategories => Set<ServiceCategory>();
    public DbSet<Service> Services => Set<Service>();
    public DbSet<EmployeeType> EmployeeTypes => Set<EmployeeType>();
    public DbSet<Price> Prices => Set<Price>();
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<Client> Clients => Set<Client>();
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<ClientTag> ClientTags => Set<ClientTag>();
    public DbSet<AppointmentTag> AppointmentTags => Set<AppointmentTag>();
    public DbSet<Equipment> Equipment => Set<Equipment>();
    public DbSet<AppointmentEquipment> AppointmentEquipment => Set<AppointmentEquipment>();
    public DbSet<FiscalReceipt> FiscalReceipts => Set<FiscalReceipt>();
    public DbSet<ClientLoyaltyAccount> ClientLoyaltyAccounts => Set<ClientLoyaltyAccount>();
    public DbSet<LoyaltyTransaction> LoyaltyTransactions => Set<LoyaltyTransaction>();
    public DbSet<AppointmentStatus> AppointmentStatuses => Set<AppointmentStatus>();
    public DbSet<Appointment> Appointments => Set<Appointment>();
    public DbSet<AppointmentServiceLine> AppointmentServiceLines => Set<AppointmentServiceLine>();
    public DbSet<Schedule> Schedules => Set<Schedule>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());
    }
}
