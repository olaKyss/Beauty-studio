using System.Globalization;
using BeautyStudioApi.Common;
using BeautyStudioApi.Data;
using BeautyStudioApi.Entities;
using BeautyStudioApi.Features.Appointments;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Features.Public;

public static class PublicBookingEndpoints
{
    private const string CancelledStatusName = "Скасовано";
    private const int NewAppointmentStatusId = 1;
    private const int MaxAvailableDateRangeDays = 90;
    private const int SlotStepMinutes = 15;

    public static IEndpointRouteBuilder MapPublicBookingEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/public/booking/{salonId:int}");

        group.MapGet("/meta", GetMeta);
        group.MapGet("/available-dates", GetAvailableDates);
        group.MapGet("/employees", GetEmployeesForDate);
        group.MapGet("/service-categories", GetServiceCategories);
        group.MapGet("/services", GetServices);
        group.MapGet("/time-slots", GetTimeSlots);

        group.MapPost("/appointments", CreatePublicAppointment)
            .RequireRateLimiting("public-booking-post");

        return app;
    }

    private static async Task<IResult> GetMeta(int salonId, AppDbContext dbContext)
    {
        var salon = await dbContext.Salons
            .AsNoTracking()
            .Where(s => s.Id == salonId)
            .Select(s => new PublicSalonMetaResponse(s.Name))
            .SingleOrDefaultAsync();

        if (salon is null)
        {
            return Results.NotFound("Салон не знайдено.");
        }

        return Results.Ok(salon);
    }

    private static async Task<IResult> GetAvailableDates(
        int salonId,
        string from,
        string to,
        AppDbContext dbContext)
    {
        if (!TryParseDate(from, out var fromDate) || !TryParseDate(to, out var toDate))
        {
            return Results.BadRequest("from and to must use yyyy-MM-dd format.");
        }

        if (toDate < fromDate)
        {
            return Results.BadRequest("to must be on or after from.");
        }

        if ((toDate.DayNumber - fromDate.DayNumber) > MaxAvailableDateRangeDays)
        {
            return Results.BadRequest($"Date range cannot exceed {MaxAvailableDateRangeDays} days.");
        }

        if (!await dbContext.Salons.AnyAsync(s => s.Id == salonId))
        {
            return Results.NotFound("Салон не знайдено.");
        }

        var employeeIds = await dbContext.Employees
            .AsNoTracking()
            .Where(e => e.SalonId == salonId && e.IsBookable)
            .Select(e => e.Id)
            .ToListAsync();

        if (employeeIds.Count == 0)
        {
            return Results.Ok(Array.Empty<string>());
        }

        var dates = await dbContext.Schedules
            .AsNoTracking()
            .Where(s => employeeIds.Contains(s.EmployeeId))
            .Where(s => s.WorkDate >= fromDate && s.WorkDate <= toDate)
            .Select(s => s.WorkDate)
            .Distinct()
            .OrderBy(d => d)
            .Select(d => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))
            .ToListAsync();

        return Results.Ok(dates);
    }

    private static async Task<IResult> GetEmployeesForDate(int salonId, string date, AppDbContext dbContext)
    {
        if (!TryParseDate(date, out var workDate))
        {
            return Results.BadRequest("date must use yyyy-MM-dd format.");
        }

        if (!await dbContext.Salons.AnyAsync(s => s.Id == salonId))
        {
            return Results.NotFound("Салон не знайдено.");
        }

        var employeeIds = await dbContext.Schedules
            .AsNoTracking()
            .Where(s => s.WorkDate == workDate)
            .Where(s => s.Employee.SalonId == salonId && s.Employee.IsBookable)
            .Select(s => s.EmployeeId)
            .Distinct()
            .ToListAsync();

        if (employeeIds.Count == 0)
        {
            return Results.Ok(Array.Empty<PublicEmployeeResponse>());
        }

        var employees = await dbContext.Employees
            .AsNoTracking()
            .Where(e => employeeIds.Contains(e.Id))
            .Include(e => e.User)
            .OrderBy(e => e.LastName)
            .ThenBy(e => e.FirstName)
            .ToListAsync();

        var response = employees
            .Select(e => new PublicEmployeeResponse(
                e.Id,
                EmployeeDisplay.GetFullName(e),
                e.PhotoUrl,
                e.JobTitle))
            .ToList();

        return Results.Ok(response);
    }

    private static async Task<IResult> GetServiceCategories(int salonId, AppDbContext dbContext)
    {
        if (!await dbContext.Salons.AnyAsync(s => s.Id == salonId))
        {
            return Results.NotFound("Салон не знайдено.");
        }

        var list = await dbContext.ServiceCategories
            .AsNoTracking()
            .OrderBy(c => c.Name)
            .Select(c => new PublicServiceCategoryResponse(c.Id, c.Name))
            .ToListAsync();

        return Results.Ok(list);
    }

    private static async Task<IResult> GetServices(int salonId, string? q, AppDbContext dbContext)
    {
        if (!await dbContext.Salons.AnyAsync(s => s.Id == salonId))
        {
            return Results.NotFound("Салон не знайдено.");
        }

        var rows = await ServiceCatalogQueries.ListServicesWithPricesAsync(dbContext, q, take: 500);
        var response = rows
            .Select(r => new PublicServiceResponse(
                r.Id,
                r.Name,
                r.ServiceCategoryId,
                r.CategoryName,
                r.DurationMinutes,
                r.PriceFrom))
            .ToList();

        return Results.Ok(response);
    }

    private static async Task<IResult> GetTimeSlots(
        int salonId,
        string date,
        int employeeId,
        int serviceId,
        AppDbContext dbContext)
    {
        if (!TryParseDate(date, out var workDate))
        {
            return Results.BadRequest("date must use yyyy-MM-dd format.");
        }

        if (!await dbContext.Salons.AnyAsync(s => s.Id == salonId))
        {
            return Results.NotFound("Салон не знайдено.");
        }

        var employee = await dbContext.Employees
            .AsNoTracking()
            .FirstOrDefaultAsync(e => e.Id == employeeId && e.SalonId == salonId && e.IsBookable);

        if (employee is null)
        {
            return Results.BadRequest("Employee is not available for booking.");
        }

        var service = await dbContext.Services
            .AsNoTracking()
            .FirstOrDefaultAsync(s => s.Id == serviceId);

        if (service is null)
        {
            return Results.BadRequest("Service does not exist.");
        }

        if (service.DurationMinutes <= 0)
        {
            return Results.BadRequest("Service has invalid duration.");
        }

        var schedules = await dbContext.Schedules
            .AsNoTracking()
            .Where(s => s.EmployeeId == employeeId && s.WorkDate == workDate)
            .OrderBy(s => s.StartTime)
            .ToListAsync();

        if (schedules.Count == 0)
        {
            return Results.Ok(Array.Empty<PublicTimeSlotResponse>());
        }

        var cancelledStatusId = await dbContext.AppointmentStatuses
            .AsNoTracking()
            .Where(s => s.Name == CancelledStatusName)
            .Select(s => (int?)s.Id)
            .FirstOrDefaultAsync();

        var dayStart = workDate.ToDateTime(TimeOnly.MinValue);
        var dayEnd = dayStart.AddDays(1);

        var appointments = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.EmployeeId == employeeId)
            .Where(a => a.StartDate >= dayStart && a.StartDate < dayEnd)
            .Where(a => cancelledStatusId == null || a.StatusId != cancelledStatusId)
            .Select(a => new { a.StartDate, a.EndDate })
            .ToListAsync();

        var duration = TimeSpan.FromMinutes(service.DurationMinutes);
        var step = TimeSpan.FromMinutes(SlotStepMinutes);
        var slots = new List<PublicTimeSlotResponse>();

        foreach (var window in schedules)
        {
            for (var t = window.StartTime; t.Add(duration) <= window.EndTime; t = t.Add(step))
            {
                var slotEnd = t.Add(duration);
                var startDt = workDate.ToDateTime(t);
                var endDt = workDate.ToDateTime(slotEnd);

                var overlaps = appointments.Any(a => a.StartDate < endDt && startDt < a.EndDate);
                if (!overlaps)
                {
                    slots.Add(new PublicTimeSlotResponse(startDt, endDt));
                }
            }
        }

        return Results.Ok(slots);
    }

    private static async Task<IResult> CreatePublicAppointment(
        int salonId,
        PublicCreateAppointmentRequest body,
        AppDbContext dbContext)
    {
        if (!await dbContext.Salons.AnyAsync(s => s.Id == salonId))
        {
            return Results.NotFound("Салон не знайдено.");
        }

        var firstName = (body.FirstName ?? string.Empty).Trim();
        var lastName = (body.LastName ?? string.Empty).Trim();

        if (string.IsNullOrWhiteSpace(firstName) || string.IsNullOrWhiteSpace(lastName))
        {
            return Results.BadRequest("First name and last name are required.");
        }

        if (firstName.Length > 100 || lastName.Length > 100)
        {
            return Results.BadRequest("First name or last name is too long.");
        }

        if (!UaPhoneNormalizer.TryNormalizeRequired(body.Phone, out var normalizedPhone, out var phoneError))
        {
            return Results.BadRequest(phoneError);
        }

        var rows = await ServiceCatalogQueries.ListServicesWithPricesAsync(dbContext, null, take: 500);
        var priceRow = rows.FirstOrDefault(r => r.Id == body.ServiceId);
        if (priceRow is null)
        {
            return Results.BadRequest("Service does not exist.");
        }

        var client = await FindOrUpsertClientAsync(dbContext, firstName, lastName, normalizedPhone);

        var appointmentRequest = new CreateOrUpdateAppointmentRequest(
            client.Id,
            body.EmployeeId,
            body.ServiceId,
            body.StartDate,
            body.EndDate,
            NewAppointmentStatusId,
            Note: null,
            TotalAmount: priceRow.PriceFrom,
            DiscountAmount: 0,
            TagIds: null,
            Equipment: null,
            FiscalReceipt: null,
            ServiceLines: null);

        var validation = await AppointmentValidation.ValidateCreateOrUpdateAsync(
            appointmentRequest,
            dbContext,
            existingAppointmentId: null,
            employeeMustBelongToSalonId: salonId);

        if (validation is not null)
        {
            return validation;
        }

        var entity = new Appointment
        {
            ClientId = client.Id,
            EmployeeId = body.EmployeeId,
            ServiceId = body.ServiceId,
            StartDate = body.StartDate,
            EndDate = body.EndDate,
            StatusId = NewAppointmentStatusId,
            Note = null,
            TotalAmount = priceRow.PriceFrom,
            DiscountAmount = 0
        };

        AppointmentLineResolution.ReplaceLines(
            entity,
            [
                new AppointmentLineResolution.Snapshot(
                    body.ServiceId,
                    1,
                    priceRow.PriceFrom,
                    priceRow.DurationMinutes,
                    priceRow.PriceFrom),
            ]);

        dbContext.Appointments.Add(entity);
        await dbContext.SaveChangesAsync();

        return Results.Created(
            $"/api/public/booking/{salonId}/appointments/{entity.Id}",
            new PublicCreateAppointmentResponse(entity.Id));
    }

    private static async Task<Client> FindOrUpsertClientAsync(
        AppDbContext dbContext,
        string firstName,
        string lastName,
        string normalizedPhone)
    {
        var existing = await dbContext.Clients
            .FirstOrDefaultAsync(c => c.Phone == normalizedPhone);

        if (existing is null)
        {
            var entity = new Client
            {
                FirstName = firstName,
                LastName = lastName,
                Phone = normalizedPhone,
            };

            dbContext.Clients.Add(entity);
            await dbContext.SaveChangesAsync();
            return entity;
        }

        existing.FirstName = firstName;
        existing.LastName = lastName;

        await dbContext.SaveChangesAsync();
        return existing;
    }

    private static bool TryParseDate(string date, out DateOnly value) =>
        DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out value);

    private sealed record PublicSalonMetaResponse(string Name);

    private sealed record PublicEmployeeResponse(int Id, string Name, string? PhotoUrl, string JobTitle);

    private sealed record PublicServiceCategoryResponse(int Id, string Name);

    private sealed record PublicServiceResponse(
        int Id,
        string Name,
        int ServiceCategoryId,
        string CategoryName,
        int DurationMinutes,
        decimal PriceFrom);

    private sealed record PublicTimeSlotResponse(DateTime StartDate, DateTime EndDate);

    private sealed record PublicCreateAppointmentRequest(
        string FirstName,
        string LastName,
        string Phone,
        int EmployeeId,
        int ServiceId,
        DateTime StartDate,
        DateTime EndDate);

    private sealed record PublicCreateAppointmentResponse(int AppointmentId);
}
