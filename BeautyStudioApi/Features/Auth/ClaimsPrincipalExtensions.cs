using System.Security.Claims;

namespace BeautyStudioApi.Features.Auth;

public static class ClaimsPrincipalExtensions
{
    public static int? GetUserId(this ClaimsPrincipal principal)
    {
        var value = principal.FindFirstValue(ClaimTypes.NameIdentifier);
        return int.TryParse(value, out var userId) ? userId : null;
    }

    public static int? GetSalonId(this ClaimsPrincipal principal)
    {
        var value = principal.FindFirstValue("salonId");
        return int.TryParse(value, out var salonId) ? salonId : null;
    }
}
