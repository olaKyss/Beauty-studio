using System.Globalization;
using System.Security.Claims;
using BeautyStudioApi.Data;
using BeautyStudioApi.Entities;
using BeautyStudioApi.Features.Appointments;
using BeautyStudioApi.Features.Auth;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Features.Admin;

public static class AdminDayScheduleEndpoints
{
    private const string CancelledStatusName = "Скасовано";
    private static readonly TimeOnly DefaultWorkdayStart = new(10, 0);
    private static readonly TimeOnly DefaultWorkdayEnd = new(20, 0);
    private const int MaxScheduleRangeDays = 120;

    public static IEndpointRouteBuilder MapAdminDayScheduleEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin").RequireAuthorization();

        group.MapGet("/appointments", GetAppointmentsByDay);
        group.MapGet("/schedules", GetSchedulesByDay);
        group.MapGet("/schedules/range", GetSchedulesInRange);
        group.MapPut("/schedules/day", ToggleScheduleDay);
        group.MapPut("/schedules/window", UpsertScheduleWindow);
        group.MapPost("/appointments", CreateAppointment);
        group.MapPut("/appointments/{id:int}", UpdateAppointment);
        group.MapPatch("/appointments/{id:int}/status", UpdateAppointmentStatus);
        group.MapGet("/clients/{id:int}", GetClientQuickView);
        group.MapGet("/lookups/tags", GetTags);
        group.MapGet("/lookups/equipment", GetEquipment);
        group.MapGet("/lookups/employee-types", GetEmployeeTypes);
        group.MapGet("/lookups/bookable-employees", GetBookableEmployeesLookup);
        group.MapGet("/lookups/appointment-services", GetAppointmentServicesLookup);

        return app;
    }

    private static async Task<IResult> GetAppointmentsByDay(string date, ClaimsPrincipal principal, AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        if (!TryParseDate(date, out var workDate))
        {
            return Results.BadRequest("Date must use yyyy-MM-dd format.");
        }

        var dayStart = workDate.ToDateTime(TimeOnly.MinValue);
        var dayEnd = dayStart.AddDays(1);

        var cancelledStatusId = await dbContext.AppointmentStatuses
            .AsNoTracking()
            .Where(s => s.Name == CancelledStatusName)
            .Select(s => (int?)s.Id)
            .FirstOrDefaultAsync();

        var appointmentEntities = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.StartDate >= dayStart && a.StartDate < dayEnd)
            .Where(a => cancelledStatusId == null || a.StatusId != cancelledStatusId)
            .Where(a => a.Employee.SalonId == salonId.Value)
            .Include(a => a.Client)
            .Include(a => a.Employee).ThenInclude(e => e.User)
            .Include(a => a.Service)
            .Include(a => a.Status)
            .Include(a => a.AppointmentTags).ThenInclude(at => at.Tag)
            .Include(a => a.AppointmentEquipmentItems).ThenInclude(ae => ae.Equipment)
            .Include(a => a.ServiceLines).ThenInclude(l => l.Service)
            .Include(a => a.FiscalReceipt)
            .OrderBy(a => a.StartDate)
            .ToListAsync();

        var appointments = appointmentEntities.Select(MapAppointment).ToList();

        return Results.Ok(appointments);
    }

    private static async Task<IResult> GetSchedulesByDay(string date, ClaimsPrincipal principal, AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        if (!TryParseDate(date, out var workDate))
        {
            return Results.BadRequest("Date must use yyyy-MM-dd format.");
        }

        var schedules = await dbContext.Schedules
            .AsNoTracking()
            .Where(s => s.WorkDate == workDate && s.Employee.IsBookable && s.Employee.SalonId == salonId.Value)
            .Include(s => s.Employee).ThenInclude(e => e.User)
            .OrderBy(s => s.StartTime)
            .ToListAsync();

        var scheduleResponses = schedules
            .Select(s => new ScheduleResponse(
                s.Id,
                s.EmployeeId,
                EmployeeDisplay.GetFullName(s.Employee),
                s.WorkDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                s.StartTime.ToString("HH:mm", CultureInfo.InvariantCulture),
                s.EndTime.ToString("HH:mm", CultureInfo.InvariantCulture)))
            .ToList();

        return Results.Ok(scheduleResponses);
    }

    private static async Task<IResult> GetSchedulesInRange(
        string from,
        string to,
        string employeeIds,
        ClaimsPrincipal principal,
        AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        if (!TryParseDate(from, out var fromDate) || !TryParseDate(to, out var toDate))
        {
            return Results.BadRequest("from and to must use yyyy-MM-dd format.");
        }

        if (toDate < fromDate)
        {
            return Results.BadRequest("to must be on or after from.");
        }

        if ((toDate.DayNumber - fromDate.DayNumber) > MaxScheduleRangeDays)
        {
            return Results.BadRequest($"Date range cannot exceed {MaxScheduleRangeDays} days.");
        }

        var idList = ParseEmployeeIdList(employeeIds);
        if (idList.Count == 0)
        {
            return Results.BadRequest("employeeIds must list at least one id.");
        }

        var validEmployees = await dbContext.Employees
            .AsNoTracking()
            .Where(e => e.SalonId == salonId.Value && idList.Contains(e.Id) && e.IsBookable)
            .Select(e => e.Id)
            .ToListAsync();

        if (validEmployees.Count != idList.Count)
        {
            return Results.BadRequest("One or more employees are invalid or not bookable for this salon.");
        }

        var schedules = await dbContext.Schedules
            .AsNoTracking()
            .Where(s => s.WorkDate >= fromDate && s.WorkDate <= toDate && idList.Contains(s.EmployeeId))
            .Include(s => s.Employee).ThenInclude(e => e.User)
            .OrderBy(s => s.EmployeeId)
            .ThenBy(s => s.WorkDate)
            .ThenBy(s => s.StartTime)
            .ToListAsync();

        var scheduleResponses = schedules
            .Select(s => new ScheduleResponse(
                s.Id,
                s.EmployeeId,
                EmployeeDisplay.GetFullName(s.Employee),
                s.WorkDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                s.StartTime.ToString("HH:mm", CultureInfo.InvariantCulture),
                s.EndTime.ToString("HH:mm", CultureInfo.InvariantCulture)))
            .ToList();

        var rangeStart = fromDate.ToDateTime(TimeOnly.MinValue);
        var rangeEndExclusive = toDate.AddDays(1).ToDateTime(TimeOnly.MinValue);

        var cancelledStatusId = await dbContext.AppointmentStatuses
            .AsNoTracking()
            .Where(s => s.Name == CancelledStatusName)
            .Select(s => (int?)s.Id)
            .FirstOrDefaultAsync();

        var appointmentRows = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => idList.Contains(a.EmployeeId))
            .Where(a => a.StartDate >= rangeStart && a.StartDate < rangeEndExclusive)
            .Where(a => cancelledStatusId == null || a.StatusId != cancelledStatusId)
            .Select(a => new { a.EmployeeId, a.StartDate })
            .ToListAsync();

        var countResponses = appointmentRows
            .GroupBy(a => (a.EmployeeId, DateOnly.FromDateTime(a.StartDate)))
            .Select(g => new AppointmentDayCountResponse(
                g.Key.EmployeeId,
                g.Key.Item2.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                g.Count()))
            .OrderBy(c => c.EmployeeId)
            .ThenBy(c => c.WorkDate)
            .ToList();

        return Results.Ok(new SchedulesRangeResponse(scheduleResponses, countResponses));
    }

    private static async Task<IResult> ToggleScheduleDay(
        ToggleScheduleDayRequest request,
        ClaimsPrincipal principal,
        AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        if (!TryParseDate(request.WorkDate, out var workDate))
        {
            return Results.BadRequest("workDate must use yyyy-MM-dd format.");
        }

        var employee = await dbContext.Employees
            .FirstOrDefaultAsync(e => e.Id == request.EmployeeId && e.SalonId == salonId.Value);

        if (employee is null || !employee.IsBookable)
        {
            return Results.BadRequest("Employee is not available for scheduling.");
        }

        var existing = await dbContext.Schedules
            .Where(s => s.EmployeeId == request.EmployeeId && s.WorkDate == workDate)
            .ToListAsync();

        if (request.IsWorking)
        {
            if (existing.Count > 0)
            {
                return Results.Ok(new ToggleScheduleDayResponse(true));
            }

            dbContext.Schedules.Add(new Schedule
            {
                EmployeeId = request.EmployeeId,
                WorkDate = workDate,
                StartTime = DefaultWorkdayStart,
                EndTime = DefaultWorkdayEnd,
            });

            await dbContext.SaveChangesAsync();
            return Results.Ok(new ToggleScheduleDayResponse(true));
        }

        if (existing.Count > 0)
        {
            dbContext.Schedules.RemoveRange(existing);
            await dbContext.SaveChangesAsync();
        }

        return Results.Ok(new ToggleScheduleDayResponse(false));
    }

    private static async Task<IResult> UpsertScheduleWindow(
        UpsertScheduleWindowRequest request,
        ClaimsPrincipal principal,
        AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        if (!TryParseDate(request.WorkDate, out var workDate))
        {
            return Results.BadRequest("workDate must use yyyy-MM-dd format.");
        }

        if (!TryParseTime(request.StartTime, out var startTime) || !TryParseTime(request.EndTime, out var endTime))
        {
            return Results.BadRequest("startTime and endTime must use HH:mm format.");
        }

        if (startTime >= endTime)
        {
            return Results.BadRequest("endTime must be later than startTime.");
        }

        TimeOnly? breakStartTime = null;
        TimeOnly? breakEndTime = null;
        if (!string.IsNullOrWhiteSpace(request.BreakStartTime) || !string.IsNullOrWhiteSpace(request.BreakEndTime))
        {
            if (string.IsNullOrWhiteSpace(request.BreakStartTime) || string.IsNullOrWhiteSpace(request.BreakEndTime))
            {
                return Results.BadRequest("breakStartTime and breakEndTime must be provided together.");
            }

            if (!TryParseTime(request.BreakStartTime, out var parsedBreakStart) || !TryParseTime(request.BreakEndTime, out var parsedBreakEnd))
            {
                return Results.BadRequest("breakStartTime and breakEndTime must use HH:mm format.");
            }

            if (parsedBreakEnd <= parsedBreakStart)
            {
                return Results.BadRequest("Break end time must be later than break start time.");
            }

            // Перерва має бути всередині зміни (не на межах), інакше втрачається сенс.
            if (parsedBreakStart <= startTime || parsedBreakEnd >= endTime)
            {
                return Results.BadRequest("Break must be inside work window.");
            }

            breakStartTime = parsedBreakStart;
            breakEndTime = parsedBreakEnd;
        }

        var employee = await dbContext.Employees
            .FirstOrDefaultAsync(e => e.Id == request.EmployeeId && e.SalonId == salonId.Value);

        if (employee is null || !employee.IsBookable)
        {
            return Results.BadRequest("Employee is not available for scheduling.");
        }

        var existing = await dbContext.Schedules
            .Where(s => s.EmployeeId == request.EmployeeId && s.WorkDate == workDate)
            .ToListAsync();

        if (existing.Count > 0)
        {
            dbContext.Schedules.RemoveRange(existing);
        }

        if (breakStartTime is null || breakEndTime is null)
        {
            dbContext.Schedules.Add(new Schedule
            {
                EmployeeId = request.EmployeeId,
                WorkDate = workDate,
                StartTime = startTime,
                EndTime = endTime,
            });
        }
        else
        {
            dbContext.Schedules.Add(new Schedule
            {
                EmployeeId = request.EmployeeId,
                WorkDate = workDate,
                StartTime = startTime,
                EndTime = breakStartTime.Value,
            });
            dbContext.Schedules.Add(new Schedule
            {
                EmployeeId = request.EmployeeId,
                WorkDate = workDate,
                StartTime = breakEndTime.Value,
                EndTime = endTime,
            });
        }

        await dbContext.SaveChangesAsync();
        return Results.NoContent();
    }

    private static List<int> ParseEmployeeIdList(string raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            return [];
        }

        var parts = raw.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        var ids = new List<int>(parts.Length);
        foreach (var part in parts)
        {
            if (int.TryParse(part, NumberStyles.Integer, CultureInfo.InvariantCulture, out var id))
            {
                ids.Add(id);
            }
        }

        return ids.Distinct().ToList();
    }

    private static bool TryParseTime(string value, out TimeOnly time)
    {
        return TimeOnly.TryParseExact(value, "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out time);
    }

    private sealed record ResolvedAppointmentLines(
        IReadOnlyList<AppointmentLineResolution.Snapshot> Snapshots,
        decimal ComputedTotal);

    private static async Task<(IResult? Error, ResolvedAppointmentLines? Ok)> ResolveAppointmentLinesOrError(
        CreateOrUpdateAppointmentRequest request,
        AppDbContext dbContext)
    {
        var snapshots = await AppointmentLineResolution.TryBuildSnapshotsAsync(
            AppointmentLineResolution.Normalize(request),
            dbContext);
        if (snapshots is null)
        {
            return (Results.BadRequest("One or more services are invalid."), null);
        }

        var computedTotal = snapshots.Sum(s => s.LineTotal);
        var computedMinutesLong = snapshots.Sum(s => (long)s.DurationMinutes * s.Quantity);
        if (computedMinutesLong > int.MaxValue)
        {
            return (Results.BadRequest("Combined service duration is too large."), null);
        }

        var computedMinutes = (int)computedMinutesLong;
        var span = request.EndDate - request.StartDate;
        if (Math.Abs(span.TotalMinutes - computedMinutes) > 2)
        {
            return (Results.BadRequest("Appointment end time must match the combined duration of all services."), null);
        }

        var discount = request.DiscountAmount ?? 0;
        if (discount > computedTotal)
        {
            return (Results.BadRequest("Discount cannot be greater than total amount."), null);
        }

        return (null, new ResolvedAppointmentLines(snapshots, computedTotal));
    }

    private static async Task<IResult> CreateAppointment(
        CreateOrUpdateAppointmentRequest request,
        ClaimsPrincipal principal,
        AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var resolved = await ResolveAppointmentLinesOrError(request, dbContext);
        if (resolved.Error is not null)
        {
            return resolved.Error;
        }

        var lines = resolved.Ok!;
        var requestForValidation = request with
        {
            TotalAmount = lines.ComputedTotal,
            ServiceId = lines.Snapshots[0].ServiceId,
        };

        var businessRuleError = await AppointmentValidation.ValidateCreateOrUpdateAsync(
            requestForValidation,
            dbContext,
            existingAppointmentId: null,
            employeeMustBelongToSalonId: salonId.Value);
        if (businessRuleError is not null)
        {
            return businessRuleError;
        }

        var entity = new Appointment
        {
            ClientId = request.ClientId,
            EmployeeId = request.EmployeeId,
            ServiceId = lines.Snapshots[0].ServiceId,
            StartDate = request.StartDate,
            EndDate = request.EndDate,
            StatusId = request.StatusId,
            Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim(),
            TotalAmount = lines.ComputedTotal,
            DiscountAmount = request.DiscountAmount ?? 0,
        };

        AppointmentLineResolution.ReplaceLines(entity, lines.Snapshots);
        ApplyAppointmentDetails(entity, request, dbContext);

        dbContext.Appointments.Add(entity);
        await dbContext.SaveChangesAsync();

        var createdEntity = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.Id == entity.Id)
            .Include(a => a.Client)
            .Include(a => a.Employee).ThenInclude(e => e.User)
            .Include(a => a.Service)
            .Include(a => a.Status)
            .Include(a => a.AppointmentTags).ThenInclude(at => at.Tag)
            .Include(a => a.AppointmentEquipmentItems).ThenInclude(ae => ae.Equipment)
            .Include(a => a.ServiceLines).ThenInclude(l => l.Service)
            .Include(a => a.FiscalReceipt)
            .SingleAsync();

        return Results.Created($"/api/admin/appointments/{entity.Id}", MapAppointment(createdEntity));
    }

    private static async Task<IResult> UpdateAppointment(
        int id,
        CreateOrUpdateAppointmentRequest request,
        ClaimsPrincipal principal,
        AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var appointment = await dbContext.Appointments
            .Include(a => a.AppointmentTags)
            .Include(a => a.AppointmentEquipmentItems)
            .Include(a => a.ServiceLines)
            .Include(a => a.FiscalReceipt)
            .Include(a => a.Employee)
            .FirstOrDefaultAsync(a => a.Id == id);
        if (appointment is null)
        {
            return Results.NotFound("Appointment not found.");
        }

        if (appointment.Employee.SalonId != salonId.Value)
        {
            return Results.NotFound("Appointment not found.");
        }

        var resolved = await ResolveAppointmentLinesOrError(request, dbContext);
        if (resolved.Error is not null)
        {
            return resolved.Error;
        }

        var lines = resolved.Ok!;
        var requestForValidation = request with
        {
            TotalAmount = lines.ComputedTotal,
            ServiceId = lines.Snapshots[0].ServiceId,
        };

        var businessRuleError = await AppointmentValidation.ValidateCreateOrUpdateAsync(
            requestForValidation,
            dbContext,
            existingAppointmentId: id,
            employeeMustBelongToSalonId: salonId.Value);
        if (businessRuleError is not null)
        {
            return businessRuleError;
        }

        appointment.ClientId = request.ClientId;
        appointment.EmployeeId = request.EmployeeId;
        appointment.ServiceId = lines.Snapshots[0].ServiceId;
        appointment.StartDate = request.StartDate;
        appointment.EndDate = request.EndDate;
        appointment.StatusId = request.StatusId;
        appointment.Note = string.IsNullOrWhiteSpace(request.Note) ? null : request.Note.Trim();
        appointment.TotalAmount = lines.ComputedTotal;
        appointment.DiscountAmount = request.DiscountAmount ?? appointment.DiscountAmount;

        AppointmentLineResolution.ReplaceLines(appointment, lines.Snapshots);
        ApplyAppointmentDetails(appointment, request, dbContext);

        await dbContext.SaveChangesAsync();

        var updatedEntity = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.Id == appointment.Id)
            .Include(a => a.Client)
            .Include(a => a.Employee).ThenInclude(e => e.User)
            .Include(a => a.Service)
            .Include(a => a.Status)
            .Include(a => a.AppointmentTags).ThenInclude(at => at.Tag)
            .Include(a => a.AppointmentEquipmentItems).ThenInclude(ae => ae.Equipment)
            .Include(a => a.ServiceLines).ThenInclude(l => l.Service)
            .Include(a => a.FiscalReceipt)
            .SingleAsync();

        return Results.Ok(MapAppointment(updatedEntity));
    }

    private static async Task<IResult> UpdateAppointmentStatus(
        int id,
        UpdateAppointmentStatusRequest request,
        ClaimsPrincipal principal,
        AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var appointment = await dbContext.Appointments
            .Include(a => a.Employee)
            .FirstOrDefaultAsync(a => a.Id == id);
        if (appointment is null)
        {
            return Results.NotFound("Appointment not found.");
        }

        if (appointment.Employee.SalonId != salonId.Value)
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

    private static async Task<IResult> GetClientQuickView(int id, ClaimsPrincipal principal, AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var clientEntity = await dbContext.Clients
            .AsNoTracking()
            .Where(c => c.Id == id)
            .Include(c => c.ClientTags).ThenInclude(ct => ct.Tag)
            .Include(c => c.LoyaltyAccount!).ThenInclude(la => la.Transactions)
            .FirstOrDefaultAsync();

        if (clientEntity is null)
        {
            return Results.NotFound("Client not found.");
        }

        var client = new ClientQuickViewResponse(
            clientEntity.Id,
            clientEntity.FirstName,
            clientEntity.LastName,
            clientEntity.Phone,
            clientEntity.Note,
            clientEntity.ReferralSource,
            clientEntity.BirthDate.HasValue ? clientEntity.BirthDate.Value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture) : null,
            clientEntity.ClientTags
                .Select(ct => new TagResponse(ct.TagId, ct.Tag.Name))
                .OrderBy(tag => tag.Name)
                .ToList(),
            0m,
            new ClientSalesAggregatesResponse(0, 0, 0m, 0m),
            new ClientHistoryAggregatesResponse(null, null, null, null),
            clientEntity.LoyaltyAccount == null
                ? new ClientLoyaltySnapshotResponse("Standard", 0, 0m, null, null)
                : new ClientLoyaltySnapshotResponse(
                    clientEntity.LoyaltyAccount.TierName,
                    clientEntity.LoyaltyAccount.PointsBalance,
                    clientEntity.LoyaltyAccount.BonusBalance,
                    clientEntity.LoyaltyAccount.LastAccrualDate,
                    clientEntity.LoyaltyAccount.LastRedemptionDate),
            clientEntity.LoyaltyAccount == null
                ? new List<ClientLoyaltyTransactionItemResponse>()
                : clientEntity.LoyaltyAccount.Transactions
                    .OrderByDescending(t => t.CreatedAt)
                    .Take(20)
                    .Select(t => new ClientLoyaltyTransactionItemResponse(
                        t.Id,
                        t.CreatedAt,
                        t.PointsDelta,
                        t.BonusDelta,
                        t.Reason))
                    .ToList());

        var latestAppointments = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.ClientId == id && a.Employee.SalonId == salonId.Value)
            .Include(a => a.Service)
            .Include(a => a.Employee).ThenInclude(e => e.User)
            .Include(a => a.Status)
            .OrderByDescending(a => a.StartDate)
            .Take(12)
            .ToListAsync();

        var latestAppointmentItems = latestAppointments
            .Select(a => new ClientAppointmentItem(
                a.Id,
                a.StartDate,
                a.EndDate,
                a.Service.Name,
                EmployeeDisplay.GetFullName(a.Employee),
                a.Status.Name,
                a.TotalAmount - a.DiscountAmount,
                a.Note))
            .ToList();

        var appointmentTotalsRaw = await dbContext.Appointments
            .AsNoTracking()
            .Where(a => a.ClientId == id && a.Employee.SalonId == salonId.Value)
            .Include(a => a.Service)
            .Include(a => a.Employee).ThenInclude(e => e.User)
            .ToListAsync();

        var appointmentTotals = appointmentTotalsRaw
            .Select(a => new
            {
                a.StartDate,
                Name = a.Service.Name,
                EmployeeName = EmployeeDisplay.GetFullName(a.Employee),
                Paid = a.TotalAmount - a.DiscountAmount
            })
            .ToList();

        var totalPaid = appointmentTotals.Sum(item => item.Paid);
        var salesCount = latestAppointmentItems.Count(item => item.TotalAmount > 0);
        var aggregates = new ClientSalesAggregatesResponse(
            appointmentTotals.Count,
            salesCount,
            totalPaid,
            appointmentTotals.Count == 0 ? 0 : Math.Round(totalPaid / appointmentTotals.Count, 2));

        var favoriteService = appointmentTotals
            .GroupBy(item => item.Name)
            .OrderByDescending(group => group.Count())
            .Select(group => group.Key)
            .FirstOrDefault();

        var favoriteEmployee = appointmentTotals
            .GroupBy(item => item.EmployeeName)
            .OrderByDescending(group => group.Count())
            .Select(group => group.Key)
            .FirstOrDefault();

        var historyAggregates = new ClientHistoryAggregatesResponse(
            appointmentTotals.OrderBy(item => item.StartDate).Select(item => (DateTime?)item.StartDate).FirstOrDefault(),
            appointmentTotals.OrderByDescending(item => item.StartDate).Select(item => (DateTime?)item.StartDate).FirstOrDefault(),
            favoriteService,
            favoriteEmployee);

        return Results.Ok(client with
        {
            LatestAppointments = latestAppointmentItems,
            SalesAggregates = aggregates,
            HistoryAggregates = historyAggregates
        });
    }

    private static async Task<IResult> GetTags(AppDbContext dbContext)
    {
        var tags = await dbContext.Tags
            .AsNoTracking()
            .OrderBy(tag => tag.Name)
            .Select(tag => new TagResponse(tag.Id, tag.Name))
            .ToListAsync();

        return Results.Ok(tags);
    }

    private static async Task<IResult> GetEquipment(AppDbContext dbContext)
    {
        var equipment = await dbContext.Equipment
            .AsNoTracking()
            .OrderBy(item => item.Name)
            .Select(item => new EquipmentLookupItemResponse(item.Id, item.Name))
            .ToListAsync();

        return Results.Ok(equipment);
    }

    private static async Task<IResult> GetEmployeeTypes(AppDbContext dbContext)
    {
        var types = await dbContext.EmployeeTypes
            .AsNoTracking()
            .OrderBy(t => t.Name)
            .Select(t => new EmployeeTypeLookupResponse(t.Id, t.Name))
            .ToListAsync();

        return Results.Ok(types);
    }

    private static async Task<IResult> GetBookableEmployeesLookup(ClaimsPrincipal principal, AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var employees = await dbContext.Employees
            .AsNoTracking()
            .Where(e => e.SalonId == salonId.Value && e.IsBookable)
            .OrderBy(e => e.LastName)
            .ThenBy(e => e.FirstName)
            .ToListAsync();

        var response = employees
            .Select(e => new BookableEmployeeLookupResponse(
                e.Id,
                e.FirstName,
                e.LastName,
                e.PhotoUrl))
            .ToList();

        return Results.Ok(response);
    }

    private static async Task<IResult> GetAppointmentServicesLookup(string? q, AppDbContext dbContext)
    {
        var rows = await ServiceCatalogQueries.ListServicesWithPricesAsync(dbContext, q, take: 200);
        var response = rows
            .Select(s => new AppointmentServiceLookupResponse(s.Id, s.Name, s.DurationMinutes, s.PriceFrom))
            .ToList();

        return Results.Ok(response);
    }

    private static void ApplyAppointmentDetails(
        Appointment appointment,
        CreateOrUpdateAppointmentRequest request,
        AppDbContext dbContext)
    {
        var normalizedTagIds = request.TagIds?.Distinct().ToHashSet() ?? [];
        appointment.AppointmentTags.Clear();
        foreach (var tagId in normalizedTagIds)
        {
            appointment.AppointmentTags.Add(new AppointmentTag
            {
                AppointmentId = appointment.Id,
                TagId = tagId
            });
        }

        appointment.AppointmentEquipmentItems.Clear();
        foreach (var equipmentRequest in request.Equipment ?? [])
        {
            if (equipmentRequest.Quantity <= 0)
            {
                continue;
            }

            appointment.AppointmentEquipmentItems.Add(new AppointmentEquipment
            {
                AppointmentId = appointment.Id,
                EquipmentId = equipmentRequest.EquipmentId,
                Quantity = equipmentRequest.Quantity
            });
        }

        if (request.FiscalReceipt is null)
        {
            if (appointment.FiscalReceipt is not null)
            {
                dbContext.FiscalReceipts.Remove(appointment.FiscalReceipt);
                appointment.FiscalReceipt = null;
            }

            return;
        }

        if (appointment.FiscalReceipt is null)
        {
            appointment.FiscalReceipt = new FiscalReceipt
            {
                AppointmentId = appointment.Id
            };
        }

        appointment.FiscalReceipt.ReceiptNumber = request.FiscalReceipt.ReceiptNumber.Trim();
        appointment.FiscalReceipt.FiscalNumber = request.FiscalReceipt.FiscalNumber.Trim();
        appointment.FiscalReceipt.PaymentMethod = request.FiscalReceipt.PaymentMethod.Trim();
        appointment.FiscalReceipt.TotalAmount = request.FiscalReceipt.TotalAmount;
        appointment.FiscalReceipt.IssuedAt = request.FiscalReceipt.IssuedAt;
        appointment.FiscalReceipt.IsFiscalized = request.FiscalReceipt.IsFiscalized;
    }

    private static AppointmentResponse MapAppointment(Appointment appointment)
    {
        var orderedLines = appointment.ServiceLines.OrderBy(l => l.SortOrder).ToList();
        IReadOnlyList<AppointmentServiceLineResponse> lineResponses;
        string displayServiceName;
        var primaryServiceId = appointment.ServiceId;
        if (orderedLines.Count > 0)
        {
            lineResponses = orderedLines
                .Select(l => new AppointmentServiceLineResponse(
                    l.ServiceId,
                    l.Service.Name,
                    l.Quantity,
                    l.UnitPrice,
                    l.DurationMinutes,
                    l.UnitPrice * l.Quantity))
                .ToList();
            displayServiceName = string.Join(
                " + ",
                orderedLines.Select(l => l.Quantity > 1 ? $"{l.Service.Name} ×{l.Quantity}" : l.Service.Name));
            primaryServiceId = orderedLines[0].ServiceId;
        }
        else
        {
            lineResponses = [];
            displayServiceName = appointment.Service.Name;
        }

        return new AppointmentResponse(
            appointment.Id,
            appointment.ClientId,
            $"{appointment.Client.FirstName} {appointment.Client.LastName}".Trim(),
            appointment.Client.Phone,
            appointment.EmployeeId,
            EmployeeDisplay.GetFullName(appointment.Employee),
            primaryServiceId,
            displayServiceName,
            lineResponses,
            appointment.StartDate,
            appointment.EndDate,
            appointment.StatusId,
            appointment.Status.Name,
            appointment.Note,
            appointment.AppointmentTags
                .Select(tag => new TagResponse(tag.TagId, tag.Tag.Name))
                .OrderBy(tag => tag.Name)
                .ToList(),
            appointment.AppointmentEquipmentItems
                .Select(item => new AppointmentEquipmentResponse(item.EquipmentId, item.Equipment.Name, item.Quantity))
                .OrderBy(item => item.EquipmentName)
                .ToList(),
            appointment.TotalAmount,
            appointment.DiscountAmount,
            appointment.TotalAmount - appointment.DiscountAmount,
            appointment.FiscalReceipt is null
                ? null
                : new FiscalReceiptResponse(
                    appointment.FiscalReceipt.ReceiptNumber,
                    appointment.FiscalReceipt.FiscalNumber,
                    appointment.FiscalReceipt.PaymentMethod,
                    appointment.FiscalReceipt.TotalAmount,
                    appointment.FiscalReceipt.IssuedAt,
                    appointment.FiscalReceipt.IsFiscalized));
    }

    private static bool TryParseDate(string date, out DateOnly value) =>
        DateOnly.TryParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out value);

    private sealed record UpdateAppointmentStatusRequest(int StatusId);

    private sealed record AppointmentServiceLineResponse(
        int ServiceId,
        string ServiceName,
        int Quantity,
        decimal UnitPrice,
        int DurationMinutes,
        decimal LineTotal);

    private sealed record AppointmentResponse(
        int Id,
        int ClientId,
        string ClientName,
        string? ClientPhone,
        int EmployeeId,
        string EmployeeName,
        int ServiceId,
        string ServiceName,
        IReadOnlyList<AppointmentServiceLineResponse> ServiceLines,
        DateTime StartDate,
        DateTime EndDate,
        int StatusId,
        string StatusName,
        string? Note,
        IReadOnlyList<TagResponse> Tags,
        IReadOnlyList<AppointmentEquipmentResponse> Equipment,
        decimal TotalAmount,
        decimal DiscountAmount,
        decimal FinalAmount,
        FiscalReceiptResponse? FiscalReceipt);

    private sealed record TagResponse(int Id, string Name);

    private sealed record AppointmentEquipmentResponse(int EquipmentId, string EquipmentName, int Quantity);

    private sealed record FiscalReceiptResponse(
        string ReceiptNumber,
        string FiscalNumber,
        string PaymentMethod,
        decimal TotalAmount,
        DateTime IssuedAt,
        bool IsFiscalized);

    private sealed record EquipmentLookupItemResponse(int Id, string Name);

    private sealed record EmployeeTypeLookupResponse(int Id, string Name);

    private sealed record BookableEmployeeLookupResponse(int Id, string FirstName, string LastName, string? PhotoUrl);

    private sealed record AppointmentServiceLookupResponse(int Id, string Name, int DurationMinutes, decimal PriceFrom);

    private sealed record ScheduleResponse(
        int Id,
        int EmployeeId,
        string EmployeeName,
        string WorkDate,
        string StartTime,
        string EndTime);

    private sealed record SchedulesRangeResponse(
        IReadOnlyList<ScheduleResponse> Schedules,
        IReadOnlyList<AppointmentDayCountResponse> AppointmentCounts);

    private sealed record AppointmentDayCountResponse(int EmployeeId, string WorkDate, int Count);

    private sealed record ToggleScheduleDayRequest(int EmployeeId, string WorkDate, bool IsWorking);
    private sealed record UpsertScheduleWindowRequest(
        int EmployeeId,
        string WorkDate,
        string StartTime,
        string EndTime,
        string? BreakStartTime,
        string? BreakEndTime);

    private sealed record ToggleScheduleDayResponse(bool IsWorking);

    private sealed record ClientQuickViewResponse(
        int Id,
        string FirstName,
        string LastName,
        string? Phone,
        string? Note,
        string? ReferralSource,
        string? BirthDate,
        IReadOnlyList<TagResponse> Tags,
        decimal Balance,
        ClientSalesAggregatesResponse SalesAggregates,
        ClientHistoryAggregatesResponse HistoryAggregates,
        ClientLoyaltySnapshotResponse Loyalty,
        IReadOnlyList<ClientLoyaltyTransactionItemResponse> LoyaltyTransactions)
    {
        public IReadOnlyList<ClientAppointmentItem> LatestAppointments { get; init; } = [];
        public IReadOnlyList<ClientSaleItemResponse> LatestSales { get; init; } = [];
    }

    private sealed record ClientAppointmentItem(
        int Id,
        DateTime StartDate,
        DateTime EndDate,
        string ServiceName,
        string EmployeeName,
        string StatusName,
        decimal TotalAmount,
        string? Note);

    private sealed record ClientSaleItemResponse(
        int Id,
        DateTime SaleDate,
        string Title,
        decimal Amount);

    private sealed record ClientSalesAggregatesResponse(
        int AppointmentsCount,
        int SalesCount,
        decimal TotalPaid,
        decimal AverageCheck);

    private sealed record ClientHistoryAggregatesResponse(
        DateTime? FirstVisitDate,
        DateTime? LastVisitDate,
        string? FavoriteServiceName,
        string? FavoriteEmployeeName);

    private sealed record ClientLoyaltySnapshotResponse(
        string TierName,
        int PointsBalance,
        decimal BonusBalance,
        DateTime? LastAccrualDate,
        DateTime? LastRedemptionDate);

    private sealed record ClientLoyaltyTransactionItemResponse(
        int Id,
        DateTime CreatedAt,
        int PointsDelta,
        decimal BonusDelta,
        string Reason);
}
