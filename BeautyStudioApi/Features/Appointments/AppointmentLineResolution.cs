using BeautyStudioApi.Data;
using BeautyStudioApi.Entities;

namespace BeautyStudioApi.Features.Appointments;

public static class AppointmentLineResolution
{
    public const int MaxLinesPerAppointment = 25;

    public static IReadOnlyList<AppointmentServiceLineRequest> Normalize(CreateOrUpdateAppointmentRequest request)
    {
        if (request.ServiceLines is { Count: > 0 } lines)
        {
            return lines
                .Select(l => new AppointmentServiceLineRequest(l.ServiceId, Math.Max(1, l.Quantity)))
                .ToList();
        }

        return [new AppointmentServiceLineRequest(request.ServiceId, 1)];
    }

    public sealed record Snapshot(
        int ServiceId,
        int Quantity,
        decimal UnitPrice,
        int DurationMinutes,
        decimal LineTotal);

    /// <summary>Повертає null, якщо послуга не знайдена в каталозі з цінами.</summary>
    public static async Task<IReadOnlyList<Snapshot>?> TryBuildSnapshotsAsync(
        IReadOnlyList<AppointmentServiceLineRequest> lines,
        AppDbContext dbContext)
    {
        var catalog = await ServiceCatalogQueries.ListServicesWithPricesAsync(dbContext, null, 500);
        var byId = catalog.ToDictionary(r => r.Id);
        var list = new List<Snapshot>(lines.Count);
        foreach (var line in lines)
        {
            if (!byId.TryGetValue(line.ServiceId, out var row))
            {
                return null;
            }

            var qty = Math.Max(1, line.Quantity);
            list.Add(new Snapshot(line.ServiceId, qty, row.PriceFrom, row.DurationMinutes, row.PriceFrom * qty));
        }

        return list;
    }

    public static void ReplaceLines(Appointment appointment, IReadOnlyList<Snapshot> snapshots)
    {
        appointment.ServiceLines.Clear();
        var order = 0;
        foreach (var snap in snapshots)
        {
            appointment.ServiceLines.Add(new AppointmentServiceLine
            {
                ServiceId = snap.ServiceId,
                Quantity = snap.Quantity,
                UnitPrice = snap.UnitPrice,
                DurationMinutes = snap.DurationMinutes,
                SortOrder = order++,
            });
        }
    }
}
