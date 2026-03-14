using System.Globalization;
using BeautyStudioApi.Data;
using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Features.Admin;

public static class AdminDayScheduleEndpoints
{
    private const string CancelledStatusName = "Скасовано";

    public static IEndpointRouteBuilder MapAdminDayScheduleEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin");

        group.MapGet("/appointments", GetAppointmentsByDay);
        group.MapGet("/schedules", GetSchedulesByDay);
        group.MapPost("/appointments", CreateAppointment);
        group.MapPut("/appointments/{id:int}", UpdateAppointment);
        group.MapPatch("/appointments/{id:int}/status", UpdateAppointmentStatus);
        group.MapGet("/clients/{id:int}", GetClientQuickView);

        return app;
    }

    private static async Task<IResult> GetAppointmentsByDay(string date, AppDbContext dbContext)
    {
        if (!TryParseDate(date, out var workDate))
        {
            return Results.BadRequest("Date must use yyyy-MM-dd format.");
        }

        var dayStart = workDate.ToDateTime(TimeOnly.MinValue);
        var dayEnd = dayStart.AddDays(1);

        var appointments = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.StartDate >= dayStart && a.StartDate < dayEnd)
            .Include(a => a.Client)
            .Include(a => a.Employee).ThenInclude(e => e.User)
            .Include(a => a.Service)
            .Include(a => a.Status)
            .OrderBy(a => a.StartDate)
            .Select(a => MapAppointment(a))
            .ToListAsync();

        return Results.Ok(appointments);
    }

    private static async Task<IResult> GetSchedulesByDay(string date, AppDbContext dbContext)
    {
        if (!TryParseDate(date, out var workDate))
        {
            return Results.BadRequest("Date must use yyyy-MM-dd format.");
        }

        var schedules = await dbContext.Schedules
            .AsNoTracking()
            .Where(s => s.WorkDate == workDate)
            .Include(s => s.Employee).ThenInclude(e => e.User)
            .OrderBy(s => s.StartTime)
            .Select(s => new ScheduleResponse(
                s.Id,
                s.EmployeeId,
                $"{s.Employee.User.FirstName} {s.Employee.User.LastName}".Trim(),
                s.WorkDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                s.StartTime.ToString("HH:mm", CultureInfo.InvariantCulture),
                s.EndTime.ToString("HH:mm", CultureInfo.InvariantCulture)))
            .ToListAsync();

        return Results.Ok(schedules);
    }

    private static async Task<IResult> CreateAppointment(CreateOrUpdateAppointmentRequest request, AppDbContext dbContext)
    {
        var businessRuleError = await ValidateAppointmentRequest(request, dbContext, existingAppointmentId: null);
        if (businessRuleError is not null)
        {
            return businessRuleError;
        }

        var entity = new Appointment
        {
            ClientId = request.ClientId,
            EmployeeId = request.EmployeeId,
            ServiceId = request.ServiceId,
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            StatusId = request.StatusId,
            Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim()
        };

        dbContext.Appointments.Add(entity);
        await dbContext.SaveChangesAsync();

        var created = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.Id == entity.Id)
            .Include(a => a.Client)
            .Include(a => a.Employee).ThenInclude(e => e.User)
            .Include(a => a.Service)
            .Include(a => a.Status)
            .Select(a => MapAppointment(a))
            .SingleAsync();

        return Results.Created($"/api/admin/appointments/{entity.Id}", created);
    }

    private static async Task<IResult> UpdateAppointment(int id, CreateOrUpdateAppointmentRequest request, AppDbContext dbContext)
    {
        var appointment = await dbContext.Appointments.FirstOrDefaultAsync(a => a.Id == id);
        if (appointment is null)
        {
            return Results.NotFound("Appointment not found.");
        }

        var businessRuleError = await ValidateAppointmentRequest(request, dbContext, id);
        if (businessRuleError is not null)
        {
            return businessRuleError;
        }

        appointment.ClientId = request.ClientId;
        appointment.EmployeeId = request.EmployeeId;
        appointment.ServiceId = request.ServiceId;
        appointment.StartDate = request.StartDate;
        appointment.EndDate = request.EndDate;
        appointment.StatusId = request.StatusId;
        appointment.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();

        await dbContext.SaveChangesAsync();

        var updated = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.Id == appointment.Id)
            .Include(a => a.Client)
            .Include(a => a.Employee).ThenInclude(e => e.User)
            .Include(a => a.Service)
            .Include(a => a.Status)
            .Select(a => MapAppointment(a))
            .SingleAsync();

        return Results.Ok(updated);
    }

    private static async Task<IResult> UpdateAppointmentStatus(int id, UpdateAppointmentStatusRequest request, AppDbContext dbContext)
    {
        var appointment = await dbContext.Appointments.FirstOrDefaultAsync(a => a.Id == id);
        if (appointment is null)
        {
            return Results.NotFound("Appointment not found.");
        }

        var statusExists = await dbContext.AppointmentStatuses.AnyAsync(s => s.Id == request.StatusId);
        if (!statusExists)
        {
            return Results.BadRequest("Status does not exist.");
        }

        appointment.StatusId = request.StatusId;
        await dbContext.SaveChangesAsync();

        return Results.NoContent();
    }

    private static async Task<IResult> GetClientQuickView(int id, AppDbContext dbContext)
    {
        var client = await dbContext.Clients
            .AsNoTracking()
            .Where(c => c.Id == id)
            .Select(c => new ClientQuickViewResponse(
                c.Id,
                c.FirstName,
                c.LastName,
                c.Note,
                c.ReferralSource,
                c.BirthDate.HasValue ? c.BirthDate.Value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : null))
            .FirstOrDefaultAsync();

        if (client is null)
        {
            return Results.NotFound("Client not found.");
        }

        var latestAppointments = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.ClientId == id)
            .Include(a => a.Service)
            .Include(a => a.Employee).ThenInclude(e => e.User)
            .Include(a => a.Status)
            .OrderByDescending(a => a.StartDate)
            .Take(5)
            .Select(a => new ClientAppointmentItem(
                a.Id,
                a.StartDate,
                a.EndDate,
                a.Service.Name,
                $"{a.Employee.User.FirstName} {a.Employee.User.LastName}".Trim(),
                a.Status.Name))
            .ToListAsync();

        return Results.Ok(client with { LatestAppointments = latestAppointments });
    }

    private static async Task<IResult?> ValidateAppointmentRequest(
        CreateOrUpdateAppointmentRequest request,
        AppDbContext dbContext,
        int? existingAppointmentId)
    {
        if (request.StartDate >= request.EndDate)
        {
            return Results.BadRequest("Appointment end time must be later than start time.");
        }

        if (request.StartDate.Date != request.EndDate.Date)
        {
            return Results.BadRequest("Appointment must be inside one calendar day.");
        }

        var referencesExist = await dbContext.Clients.AnyAsync(c => c.Id == request.ClientId)
            && await dbContext.Employees.AnyAsync(e => e.Id == request.EmployeeId)
            && await dbContext.Services.AnyAsync(s => s.Id == request.ServiceId)
            && await dbContext.AppointmentStatuses.AnyAsync(s => s.Id == request.StatusId);

        if (!referencesExist)
        {
            return Results.BadRequest("One or more referenced entities do not exist.");
        }

        var workDate = DateOnly.FromDateTime(request.StartDate);
        var startTime = TimeOnly.FromDateTime(request.StartDate);
        var endTime = TimeOnly.FromDateTime(request.EndDate);

        var inWorkHours = await dbContext.Schedules
            .AsNoTracking()
            .Where(s => s.EmployeeId == request.EmployeeId && s.WorkDate == workDate)
            .AnyAsync(s => s.StartTime <= startTime && s.EndTime >= endTime);

        if (!inWorkHours)
        {
            return Results.BadRequest("Appointment is outside employee work schedule.");
        }

        var cancelledStatusId = await dbContext.AppointmentStatuses
            .AsNoTracking()
            .Where(s => s.Name == CancelledStatusName)
            .Select(s => (int?)s.Id)
            .FirstOrDefaultAsync();

        var occupiedTime = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.EmployeeId == request.EmployeeId)
            .Where(a => existingAppointmentId == null || a.Id != existingAppointmentId)
            .Where(a => cancelledStatusId == null || a.StatusId != cancelledStatusId)
            .AnyAsync(a => a.StartDate < request.EndDate && request.StartDate < a.EndDate);

        if (occupiedTime)
        {
            return Results.BadRequest("Selected time slot is already occupied.");
        }

        return null;
    }

    private static AppointmentResponse MapAppointment(Appointment appointment) =>
        new(
            appointment.Id,
            appointment.ClientId,
            $"{appointment.Client.FirstName} {appointment.Client.LastName}".Trim(),
            appointment.EmployeeId,
            $"{appointment.Employee.User.FirstName} {appointment.Employee.User.LastName}".Trim(),
            appointment.ServiceId,
            appointment.Service.Name,
            appointment.StartDate,
            appointment.EndDate,
            appointment.StatusId,
            appointment.Status.Name,
            appointment.Note);

    private static bool TryParseDate(string date, out DateOnly value) =>
        DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out value);

    private sealed record CreateOrUpdateAppointmentRequest(
        int ClientId,
        int EmployeeId,
        int ServiceId,
        DateTime StartDate,
        DateTime EndDate,
        int StatusId,
        string? Note);

    private sealed record UpdateAppointmentStatusRequest(int StatusId);

    private sealed record AppointmentResponse(
        int Id,
        int ClientId,
        string ClientName,
        int EmployeeId,
        string EmployeeName,
        int ServiceId,
        string ServiceName,
        DateTime StartDate,
        DateTime EndDate,
        int StatusId,
        string StatusName,
        string? Note);

    private sealed record ScheduleResponse(
        int Id,
        int EmployeeId,
        string EmployeeName,
        string WorkDate,
        string StartTime,
        string EndTime);

    private sealed record ClientQuickViewResponse(
        int Id,
        string FirstName,
        string LastName,
        string? Note,
        string? ReferralSource,
        string? BirthDate)
    {
        public IReadOnlyList<ClientAppointmentItem> LatestAppointments { get; init; } = [];
    }

    private sealed record ClientAppointmentItem(
        int Id,
        DateTime StartDate,
        DateTime EndDate,
        string ServiceName,
        string EmployeeName,
        string StatusName);
}
