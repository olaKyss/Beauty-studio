using System.Globalization;
using System.Security.Claims;
using BeautyStudioApi.Common;
using BeautyStudioApi.Data;
using BeautyStudioApi.Entities;
using BeautyStudioApi.Features.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Features.Clients;

public static class ClientManagementEndpoints
{
    private const string CancelledAppointmentStatusName = "Скасовано";

    public static IEndpointRouteBuilder MapClientManagementEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin").RequireAuthorization();

        group.MapGet("/clients/lookup", LookupClientByPhone);
        group.MapGet("/clients", ListClients);
        group.MapPost("/clients", UpsertClient);
        group.MapPut("/clients/{id:int}", UpdateClient);

        return app;
    }

    private static async Task<IResult> LookupClientByPhone(string phone, AppDbContext dbContext)
    {
        if (!UaPhoneNormalizer.TryNormalizeRequired(phone, out var normalizedPhone, out var phoneError))
        {
            return Results.BadRequest(phoneError);
        }

        var entity = await dbContext.Clients
            .AsNoTracking()
            .Where(c => c.Phone != null && c.Phone == normalizedPhone)
            .Select(c => new ClientLookupResponse(c.Id, c.FirstName, c.LastName))
            .SingleOrDefaultAsync();

        if (entity is null)
        {
            return Results.NotFound("Client not found.");
        }

        return Results.Ok(entity);
    }

    private static async Task<IResult> ListClients(string? q, ClaimsPrincipal principal, AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var cancelledStatusId = await dbContext.AppointmentStatuses
            .AsNoTracking()
            .Where(s => s.Name == CancelledAppointmentStatusName)
            .Select(s => (int?)s.Id)
            .FirstOrDefaultAsync();

        var term = (q ?? string.Empty).Trim();

        var query = dbContext.Clients
            .AsNoTracking()
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(term))
        {
            var lowered = term.ToLowerInvariant();
            query = query.Where(c =>
                c.FirstName.ToLower().Contains(lowered) ||
                c.LastName.ToLower().Contains(lowered) ||
                (c.Phone != null && c.Phone.ToLower().Contains(lowered)));
        }

        var salonIdValue = salonId.Value;

        var list = await query
            .OrderBy(c => c.LastName)
            .ThenBy(c => c.FirstName)
            .Select(c => new ClientListItemResponse(
                c.Id,
                c.FirstName,
                c.LastName,
                c.Phone,
                c.BirthDate.HasValue ? c.BirthDate.Value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : null,
                dbContext.Appointments
                    .Where(a =>
                        a.ClientId == c.Id &&
                        a.Employee.SalonId == salonIdValue &&
                        (!cancelledStatusId.HasValue || a.StatusId != cancelledStatusId.Value))
                    .OrderByDescending(a => a.StartDate)
                    .Select(a => (DateTime?)a.StartDate)
                    .FirstOrDefault(),
                dbContext.Appointments
                    .Where(a =>
                        a.ClientId == c.Id &&
                        a.Employee.SalonId == salonIdValue &&
                        (!cancelledStatusId.HasValue || a.StatusId != cancelledStatusId.Value))
                    .OrderByDescending(a => a.StartDate)
                    .Select(a => a.Service.Name)
                    .FirstOrDefault()))
            .Take(200)
            .ToListAsync();

        return Results.Ok(list);
    }

    private static async Task<IResult> UpsertClient(CreateClientBody request, AppDbContext dbContext)
    {
        var firstName = request.FirstName.Trim();
        var lastName = request.LastName.Trim();

        if (string.IsNullOrWhiteSpace(firstName) || string.IsNullOrWhiteSpace(lastName))
        {
            return Results.BadRequest("First name and last name are required.");
        }

        if (firstName.Length > 100 || lastName.Length > 100)
        {
            return Results.BadRequest("First name or last name is too long.");
        }

        if (!UaPhoneNormalizer.TryNormalizeRequired(request.Phone, out var normalizedPhone, out var phoneError))
        {
            return Results.BadRequest(phoneError);
        }

        DateOnly? birthDate = null;
        if (!string.IsNullOrWhiteSpace(request.BirthDate))
        {
            var trimmed = request.BirthDate.Trim();
            if (!DateOnly.TryParseExact(trimmed, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
            {
                return Results.BadRequest("BirthDate must use yyyy-MM-dd format.");
            }

            birthDate = parsed;
        }

        var existing = await dbContext.Clients
            .Where(c => c.Phone == normalizedPhone)
            .SingleOrDefaultAsync();

        if (existing is null)
        {
            var entity = new Client
            {
                FirstName = firstName,
                LastName = lastName,
                Phone = normalizedPhone,
                BirthDate = birthDate,
                ReferralSource = string.IsNullOrWhiteSpace(request.ReferralSource) ? null : request.ReferralSource.Trim(),
                Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
            };

            dbContext.Clients.Add(entity);
            await dbContext.SaveChangesAsync();

            return Results.Created($"/api/admin/clients/{entity.Id}", new ClientUpsertResponse(entity.Id));
        }

        existing.FirstName = firstName;
        existing.LastName = lastName;
        existing.BirthDate = birthDate;
        existing.ReferralSource = string.IsNullOrWhiteSpace(request.ReferralSource) ? null : request.ReferralSource.Trim();
        existing.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();

        await dbContext.SaveChangesAsync();

        return Results.Ok(new ClientUpsertResponse(existing.Id));
    }

    private static async Task<IResult> UpdateClient(int id, UpdateClientBody request, AppDbContext dbContext)
    {
        var entity = await dbContext.Clients
            .FirstOrDefaultAsync(c => c.Id == id);

        if (entity is null)
        {
            return Results.NotFound();
        }

        var firstName = request.FirstName.Trim();
        var lastName = request.LastName.Trim();

        if (string.IsNullOrWhiteSpace(firstName) || string.IsNullOrWhiteSpace(lastName))
        {
            return Results.BadRequest("First name and last name are required.");
        }

        if (firstName.Length > 100 || lastName.Length > 100)
        {
            return Results.BadRequest("First name or last name is too long.");
        }

        if (!UaPhoneNormalizer.TryNormalizeRequired(request.Phone, out var normalizedPhone, out var phoneError))
        {
            return Results.BadRequest(phoneError);
        }

        var phoneTaken = await dbContext.Clients
            .AnyAsync(c => c.Id != id && c.Phone == normalizedPhone);
        if (phoneTaken)
        {
            return Results.Conflict("Another client already exists with this phone.");
        }

        DateOnly? birthDate = null;
        if (!string.IsNullOrWhiteSpace(request.BirthDate))
        {
            var trimmed = request.BirthDate.Trim();
            if (!DateOnly.TryParseExact(trimmed, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed))
            {
                return Results.BadRequest("BirthDate must use yyyy-MM-dd format.");
            }

            birthDate = parsed;
        }

        entity.FirstName = firstName;
        entity.LastName = lastName;
        entity.Phone = normalizedPhone;
        entity.BirthDate = birthDate;
        entity.ReferralSource = string.IsNullOrWhiteSpace(request.ReferralSource) ? null : request.ReferralSource.Trim();
        entity.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();

        await dbContext.SaveChangesAsync();

        return Results.Ok(new ClientUpsertResponse(entity.Id));
    }

    private sealed record ClientLookupResponse(int Id, string FirstName, string LastName);

    private sealed record ClientUpsertResponse(int Id);

    private sealed record ClientListItemResponse(
        int Id,
        string FirstName,
        string LastName,
        string? Phone,
        string? BirthDate,
        DateTime? LastAppointmentStartDate,
        string? LastAppointmentServiceName);

    private sealed record CreateClientBody(
        string FirstName,
        string LastName,
        string Phone,
        string? BirthDate,
        string? ReferralSource,
        string? Note);

    private sealed record UpdateClientBody(
        string FirstName,
        string LastName,
        string Phone,
        string? BirthDate,
        string? ReferralSource,
        string? Note);
}

