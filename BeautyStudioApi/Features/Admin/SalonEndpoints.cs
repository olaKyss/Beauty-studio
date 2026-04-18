using System.Security.Claims;
using BeautyStudioApi.Data;
using BeautyStudioApi.Features.Auth;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Features.Admin;

public static class SalonEndpoints
{
    public static IEndpointRouteBuilder MapSalonEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin/salon").RequireAuthorization();

        group.MapGet("", GetSalon);
        group.MapPut("", UpdateSalon).RequireAuthorization("OwnerOnly");

        return app;
    }

    private static async Task<IResult> GetSalon(ClaimsPrincipal principal, AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var name = await dbContext.Salons
            .AsNoTracking()
            .Where(s => s.Id == salonId.Value)
            .Select(s => s.Name)
            .FirstOrDefaultAsync();

        if (name is null)
        {
            return Results.NotFound("Salon not found.");
        }

        return Results.Ok(new SalonResponse(name));
    }

    private static async Task<IResult> UpdateSalon(UpdateSalonRequest request, ClaimsPrincipal principal, AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        var userId = principal.GetUserId();
        if (salonId is null || userId is null)
        {
            return Results.Forbid();
        }

        var nextName = (request.Name ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(nextName))
        {
            return Results.BadRequest("Salon name is required.");
        }

        if (nextName.Length > 120)
        {
            return Results.BadRequest("Salon name is too long.");
        }

        var salon = await dbContext.Salons.FirstOrDefaultAsync(s => s.Id == salonId.Value && s.OwnerId == userId.Value);
        if (salon is null)
        {
            return Results.NotFound("Salon not found.");
        }

        salon.Name = nextName;
        await dbContext.SaveChangesAsync();

        return Results.Ok(new SalonResponse(salon.Name));
    }

    public sealed record UpdateSalonRequest(string Name);
    public sealed record SalonResponse(string Name);
}

