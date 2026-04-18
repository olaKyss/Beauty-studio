using System.Security.Claims;
using BeautyStudioApi.Data;
using BeautyStudioApi.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;

namespace BeautyStudioApi.Authorization;

public sealed class SalonManagerHandler : AuthorizationHandler<SalonManagerRequirement>
{
    private readonly AppDbContext _dbContext;

    public SalonManagerHandler(AppDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    protected override async Task HandleRequirementAsync(
        AuthorizationHandlerContext context,
        SalonManagerRequirement requirement)
    {
        var userIdValue = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
        var salonIdValue = context.User.FindFirstValue("salonId");
        var role = context.User.FindFirstValue(ClaimTypes.Role);

        if (userIdValue is null || salonIdValue is null || role is null)
        {
            return;
        }

        if (!int.TryParse(userIdValue, out var userId) || !int.TryParse(salonIdValue, out var salonId))
        {
            return;
        }

        if (role == nameof(UserRole.Owner))
        {
            var owns = await _dbContext.Salons
                .AsNoTracking()
                .AnyAsync(s => s.Id == salonId && s.OwnerId == userId);
            if (owns)
            {
                context.Succeed(requirement);
            }

            return;
        }

        if (role == nameof(UserRole.Employee))
        {
            var isSalonAdmin = await _dbContext.Employees
                .AsNoTracking()
                .AnyAsync(e =>
                    e.UserId == userId
                    && e.SalonId == salonId
                    && e.StaffKind == StaffKind.SalonAdmin);
            if (isSalonAdmin)
            {
                context.Succeed(requirement);
            }
        }
    }
}
