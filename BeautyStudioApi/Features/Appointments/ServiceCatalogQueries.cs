using BeautyStudioApi.Data;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Features.Appointments;

public static class ServiceCatalogQueries
{
    /// <summary>
    /// Same pricing rule as admin <c>GetAppointmentServicesLookup</c>: price for the first client-visible employee type.
    /// </summary>
    public static async Task<IReadOnlyList<ServiceLookupRow>> ListServicesWithPricesAsync(
        AppDbContext dbContext,
        string? searchTerm,
        int take = 500)
    {
        var term = (searchTerm ?? string.Empty).Trim().ToLowerInvariant();

        var query = dbContext.Services
            .AsNoTracking()
            .Include(s => s.ServiceCategory)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(term))
        {
            query = query.Where(s =>
                s.Name.ToLower().Contains(term)
                || s.ServiceCategory.Name.ToLower().Contains(term));
        }

        var services = await query
            .OrderBy(s => s.ServiceCategory.Name)
            .ThenBy(s => s.Name)
            .Take(take)
            .ToListAsync();

        var serviceIds = services.Select(s => s.Id).ToList();

        var visibleTypeId = await dbContext.EmployeeTypes
            .AsNoTracking()
            .Where(et => et.VisibleToClients)
            .Select(et => et.Id)
            .OrderBy(id => id)
            .FirstOrDefaultAsync();

        var hiddenTypeId = await dbContext.EmployeeTypes
            .AsNoTracking()
            .Where(et => !et.VisibleToClients)
            .Select(et => et.Id)
            .OrderBy(id => id)
            .FirstOrDefaultAsync();

        var prices = await dbContext.Prices
            .AsNoTracking()
            .Where(p => serviceIds.Contains(p.ServiceId))
            .Where(p => (visibleTypeId != 0 && p.EmployeeTypeId == visibleTypeId) || (hiddenTypeId != 0 && p.EmployeeTypeId == hiddenTypeId))
            .ToListAsync();

        var pricesByService = prices
            .GroupBy(p => p.ServiceId)
            .ToDictionary(
                g => g.Key,
                g => g.ToDictionary(p => p.EmployeeTypeId, p => p.Value));

        decimal PriceFromFor(int serviceId)
        {
            if (visibleTypeId == 0)
            {
                return 0m;
            }

            if (!pricesByService.TryGetValue(serviceId, out var map))
            {
                return 0m;
            }

            return map.TryGetValue(visibleTypeId, out var value) ? value : 0m;
        }

        return services
            .Select(s => new ServiceLookupRow(
                s.Id,
                s.Name,
                s.ServiceCategoryId,
                s.ServiceCategory.Name,
                s.DurationMinutes,
                PriceFromFor(s.Id)))
            .ToList();
    }
}

public sealed record ServiceLookupRow(
    int Id,
    string Name,
    int ServiceCategoryId,
    string CategoryName,
    int DurationMinutes,
    decimal PriceFrom);
