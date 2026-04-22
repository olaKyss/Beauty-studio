using BeautyStudioApi.Data;
using BeautyStudioApi.Entities;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Features.Appointments;

public static class AppointmentValidation
{
    private const string CancelledStatusName = "Скасовано";

    /// <param name="employeeMustBelongToSalonId">When set, employee must have this <see cref="Employee.SalonId"/> and be bookable.</param>
    public static async Task<IResult?> ValidateCreateOrUpdateAsync(
        CreateOrUpdateAppointmentRequest request,
        AppDbContext dbContext,
        int? existingAppointmentId,
        int? employeeMustBelongToSalonId)
    {
        if (request.StartDate >= request.EndDate)
        {
            return Results.BadRequest("Appointment end time must be later than start time.");
        }

        if (request.StartDate.Date != request.EndDate.Date)
        {
            return Results.BadRequest("Appointment must be inside one calendar day.");
        }

        if (request.TotalAmount is < 0 || request.DiscountAmount is < 0)
        {
            return Results.BadRequest("Total and discount must be non-negative.");
        }

        if (request.TotalAmount.HasValue && request.DiscountAmount.HasValue && request.DiscountAmount > request.TotalAmount)
        {
            return Results.BadRequest("Discount cannot be greater than total amount.");
        }

        if (request.FiscalReceipt is not null &&
            (string.IsNullOrWhiteSpace(request.FiscalReceipt.ReceiptNumber)
             || string.IsNullOrWhiteSpace(request.FiscalReceipt.FiscalNumber)
             || string.IsNullOrWhiteSpace(request.FiscalReceipt.PaymentMethod)))
        {
            return Results.BadRequest("Fiscal receipt fields are required.");
        }

        var clientOk = await dbContext.Clients.AnyAsync(c => c.Id == request.ClientId);
        if (!clientOk)
        {
            return Results.BadRequest("One or more referenced entities do not exist.");
        }

        var employeeOk = employeeMustBelongToSalonId is int sid
            ? await dbContext.Employees.AnyAsync(e =>
                e.Id == request.EmployeeId && e.IsBookable && e.SalonId == sid)
            : await dbContext.Employees.AnyAsync(e => e.Id == request.EmployeeId && e.IsBookable);

        if (!employeeOk)
        {
            return Results.BadRequest("One or more referenced entities do not exist.");
        }

        var normalizedLines = AppointmentLineResolution.Normalize(request);
        if (normalizedLines.Count == 0 || normalizedLines.Count > AppointmentLineResolution.MaxLinesPerAppointment)
        {
            return Results.BadRequest("Appointment must include between 1 and 25 service lines.");
        }

        if (request.ServiceId != normalizedLines[0].ServiceId)
        {
            return Results.BadRequest("ServiceId must match the first service line.");
        }

        var lineServiceIds = normalizedLines.Select(l => l.ServiceId).Distinct().ToList();
        var existingServiceIds = await dbContext.Services
            .AsNoTracking()
            .Where(s => lineServiceIds.Contains(s.Id))
            .Select(s => s.Id)
            .ToListAsync();

        if (existingServiceIds.Count != lineServiceIds.Count)
        {
            return Results.BadRequest("One or more referenced entities do not exist.");
        }

        var statusOk = await dbContext.AppointmentStatuses.AnyAsync(s => s.Id == request.StatusId);
        if (!statusOk)
        {
            return Results.BadRequest("One or more referenced entities do not exist.");
        }

        var tagIds = request.TagIds?.Distinct().ToList() ?? [];
        if (tagIds.Count > 0)
        {
            var existingTagIds = await dbContext.Tags
                .AsNoTracking()
                .Where(tag => tagIds.Contains(tag.Id))
                .Select(tag => tag.Id)
                .ToListAsync();

            if (existingTagIds.Count != tagIds.Count)
            {
                return Results.BadRequest("One or more tags do not exist.");
            }
        }

        var equipmentIds = request.Equipment?.Select(item => item.EquipmentId).Distinct().ToList() ?? [];
        if (equipmentIds.Count > 0)
        {
            var existingEquipmentIds = await dbContext.Equipment
                .AsNoTracking()
                .Where(item => equipmentIds.Contains(item.Id))
                .Select(item => item.Id)
                .ToListAsync();

            if (existingEquipmentIds.Count != equipmentIds.Count)
            {
                return Results.BadRequest("One or more equipment items do not exist.");
            }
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
}
