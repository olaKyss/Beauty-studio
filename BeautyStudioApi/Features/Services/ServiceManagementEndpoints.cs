using System.Globalization;
using BeautyStudioApi.Data;
using BeautyStudioApi.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Features.Services;

public static class ServiceManagementEndpoints
{
    public static IEndpointRouteBuilder MapServiceManagementEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin").RequireAuthorization("OwnerOnly");

        group.MapGet("/services", ListServices);
        group.MapGet("/lookups/service-categories", GetServiceCategories);

        group.MapPost("/services", CreateService);
        group.MapPut("/services/{id:int}", UpdateService);
        group.MapDelete("/services/{id:int}", DeleteService);

        // Minimal category support for creating/updating services
        group.MapPost("/service-categories", CreateServiceCategory);
        group.MapPut("/service-categories/{id:int}", UpdateServiceCategory);
        group.MapDelete("/service-categories/{id:int}", DeleteServiceCategory);

        return app;
    }

    private static async Task<IResult> ListServices(
        string? q,
        AppDbContext dbContext)
    {
        var term = (q ?? string.Empty).Trim().ToLowerInvariant();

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
            .Take(200)
            .ToListAsync();

        var serviceIds = services.Select(s => s.Id).ToList();

        // "Ціна" в UI зараз прив’язана до (передбачуваних) типів персоналу:
        // - fixed/range => Value для visible типу (from) та hidden типу (to)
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
            if (visibleTypeId == 0) return 0m;
            if (!pricesByService.TryGetValue(serviceId, out var map)) return 0m;
            return map.TryGetValue(visibleTypeId, out var value) ? value : 0m;
        }

        decimal PriceToFor(int serviceId)
        {
            if (hiddenTypeId == 0) return PriceFromFor(serviceId);
            if (!pricesByService.TryGetValue(serviceId, out var map)) return PriceFromFor(serviceId);
            return map.TryGetValue(hiddenTypeId, out var value) ? value : PriceFromFor(serviceId);
        }

        var response = services.Select(s => new ServiceListItemResponse(
            s.Id,
            s.Name,
            s.ServiceCategoryId,
            s.ServiceCategory.Name,
            s.DurationMinutes,
            PriceFromFor(s.Id),
            PriceToFor(s.Id))).ToList();

        return Results.Ok(response);
    }

    private static async Task<IResult> GetServiceCategories(AppDbContext dbContext)
    {
        var categories = await dbContext.ServiceCategories
            .AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new ServiceCategoryLookupResponse(c.Id, c.Name, c.Description))
            .ToListAsync();

        return Results.Ok(categories);
    }

    private static async Task<IResult> CreateService(CreateOrUpdateServiceBody request, AppDbContext dbContext)
    {
        var serviceCategoryExists = await dbContext.ServiceCategories
            .AsNoTracking()
            .AnyAsync(c => c.Id == request.ServiceCategoryId);

        if (!serviceCategoryExists)
        {
            return Results.BadRequest("Service category does not exist.");
        }

        var normalizedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(normalizedName))
        {
            return Results.BadRequest("Name is required.");
        }

        if (normalizedName.Length > 200)
        {
            return Results.BadRequest("Name is too long (max 200).");
        }

        if (request.DurationMinutes <= 0)
        {
            return Results.BadRequest("DurationMinutes must be > 0.");
        }

        if (request.PriceFrom < 0 || request.PriceTo < 0)
        {
            return Results.BadRequest("Prices must be non-negative.");
        }

        var entity = new Service
        {
            Name = normalizedName,
            DurationMinutes = request.DurationMinutes,
            ServiceCategoryId = request.ServiceCategoryId,
        };

        dbContext.Services.Add(entity);
        await dbContext.SaveChangesAsync();

        await UpsertServicePrices(
            dbContext,
            entity.Id,
            request.PriceFrom,
            request.PriceTo);

        return Results.Created($"/api/admin/services/{entity.Id}", new { id = entity.Id });
    }

    private static async Task<IResult> UpdateService(
        int id,
        CreateOrUpdateServiceBody request,
        AppDbContext dbContext)
    {
        var entity = await dbContext.Services.FirstOrDefaultAsync(s => s.Id == id);
        if (entity is null)
        {
            return Results.NotFound();
        }

        var serviceCategoryExists = await dbContext.ServiceCategories
            .AsNoTracking()
            .AnyAsync(c => c.Id == request.ServiceCategoryId);

        if (!serviceCategoryExists)
        {
            return Results.BadRequest("Service category does not exist.");
        }

        var normalizedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(normalizedName))
        {
            return Results.BadRequest("Name is required.");
        }

        if (normalizedName.Length > 200)
        {
            return Results.BadRequest("Name is too long (max 200).");
        }

        if (request.DurationMinutes <= 0)
        {
            return Results.BadRequest("DurationMinutes must be > 0.");
        }

        if (request.PriceFrom < 0 || request.PriceTo < 0)
        {
            return Results.BadRequest("Prices must be non-negative.");
        }

        entity.Name = normalizedName;
        entity.DurationMinutes = request.DurationMinutes;
        entity.ServiceCategoryId = request.ServiceCategoryId;

        await dbContext.SaveChangesAsync();

        await UpsertServicePrices(
            dbContext,
            entity.Id,
            request.PriceFrom,
            request.PriceTo);

        return Results.NoContent();
    }

    private static async Task<IResult> DeleteService(int id, AppDbContext dbContext)
    {
        var entity = await dbContext.Services.FirstOrDefaultAsync(s => s.Id == id);
        if (entity is null)
        {
            return Results.NotFound();
        }

        // Prices мають FK із Restrict, тому їх видаляємо вручну.
        var prices = await dbContext.Prices.Where(p => p.ServiceId == id).ToListAsync();
        if (prices.Count > 0)
        {
            dbContext.Prices.RemoveRange(prices);
            await dbContext.SaveChangesAsync();
        }

        dbContext.Services.Remove(entity);
        await dbContext.SaveChangesAsync();

        return Results.NoContent();
    }

    private static async Task UpsertServicePrices(
        AppDbContext dbContext,
        int serviceId,
        decimal priceFrom,
        decimal priceTo)
    {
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

        if (visibleTypeId != 0)
        {
            await UpsertPrice(dbContext, serviceId, visibleTypeId, priceFrom);
        }

        if (hiddenTypeId != 0)
        {
            await UpsertPrice(dbContext, serviceId, hiddenTypeId, priceTo);
        }
    }

    private static async Task UpsertPrice(AppDbContext dbContext, int serviceId, int employeeTypeId, decimal value)
    {
        var existing = await dbContext.Prices
            .FirstOrDefaultAsync(p => p.ServiceId == serviceId && p.EmployeeTypeId == employeeTypeId);

        if (existing is null)
        {
            dbContext.Prices.Add(new Price
            {
                ServiceId = serviceId,
                EmployeeTypeId = employeeTypeId,
                Value = value,
            });
            await dbContext.SaveChangesAsync();
            return;
        }

        existing.Value = value;
        await dbContext.SaveChangesAsync();
    }

    private sealed record ServiceListItemResponse(
        int Id,
        string Name,
        int ServiceCategoryId,
        string CategoryName,
        int DurationMinutes,
        decimal PriceFrom,
        decimal PriceTo);

    private sealed record ServiceCategoryLookupResponse(int Id, string Name, string? Description);

    private sealed record CreateOrUpdateServiceBody(
        string Name,
        int ServiceCategoryId,
        int DurationMinutes,
        decimal PriceFrom,
        decimal PriceTo);

    private static async Task<IResult> CreateServiceCategory(CreateServiceCategoryBody request, AppDbContext dbContext)
    {
        var normalizedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(normalizedName))
        {
            return Results.BadRequest("Name is required.");
        }

        if (normalizedName.Length > 100)
        {
            return Results.BadRequest("Name is too long (max 100).");
        }

        var description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        if (description != null && description.Length > 500)
        {
            return Results.BadRequest("Description is too long (max 500).");
        }

        // No unique constraint currently; allow duplicates to avoid breaking existing DB state.
        var entity = new ServiceCategory
        {
            Name = normalizedName,
            Description = description,
        };

        dbContext.ServiceCategories.Add(entity);
        await dbContext.SaveChangesAsync();

        return Results.Created($"/api/admin/service-categories/{entity.Id}", new { id = entity.Id });
    }

    private static async Task<IResult> UpdateServiceCategory(
        int id,
        CreateServiceCategoryBody request,
        AppDbContext dbContext)
    {
        var entity = await dbContext.ServiceCategories.FirstOrDefaultAsync(c => c.Id == id);
        if (entity is null)
        {
            return Results.NotFound();
        }

        var normalizedName = request.Name.Trim();
        if (string.IsNullOrWhiteSpace(normalizedName))
        {
            return Results.BadRequest("Name is required.");
        }

        if (normalizedName.Length > 100)
        {
            return Results.BadRequest("Name is too long (max 100).");
        }

        var description = string.IsNullOrWhiteSpace(request.Description) ? null : request.Description.Trim();
        if (description != null && description.Length > 500)
        {
            return Results.BadRequest("Description is too long (max 500).");
        }

        entity.Name = normalizedName;
        entity.Description = description;
        await dbContext.SaveChangesAsync();

        return Results.NoContent();
    }

    private static async Task<IResult> DeleteServiceCategory(int id, AppDbContext dbContext)
    {
        var entity = await dbContext.ServiceCategories.FirstOrDefaultAsync(c => c.Id == id);
        if (entity is null)
        {
            return Results.NotFound();
        }

        var hasServices = await dbContext.Services.AsNoTracking().AnyAsync(s => s.ServiceCategoryId == id);
        if (hasServices)
        {
            return Results.BadRequest(
                "Неможливо видалити категорію: у ній є послуги. Спочатку видаліть або перенесіть послуги в іншу категорію.");
        }

        dbContext.ServiceCategories.Remove(entity);
        await dbContext.SaveChangesAsync();

        return Results.NoContent();
    }

    private sealed record CreateServiceCategoryBody(
        string Name,
        string? Description);
}

