using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using BeautyStudioApi.Data;
using BeautyStudioApi.Entities;
using BeautyStudioApi.Enums;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.Tokens;

namespace BeautyStudioApi.Features.Auth;

public static class AuthEndpoints
{
    public static IEndpointRouteBuilder MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/auth");

        group.MapPost("/register-owner", RegisterOwner);
        group.MapPost("/login", Login);

        return app;
    }

    private static async Task<IResult> RegisterOwner(
        RegisterOwnerRequest request,
        AppDbContext dbContext,
        IPasswordHasher<User> passwordHasher)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var firstName = request.FirstName.Trim();
        var lastName = request.LastName.Trim();
        var salonName = request.SalonName.Trim();

        if (string.IsNullOrWhiteSpace(email)
            || string.IsNullOrWhiteSpace(request.Password)
            || string.IsNullOrWhiteSpace(firstName)
            || string.IsNullOrWhiteSpace(lastName)
            || string.IsNullOrWhiteSpace(salonName))
        {
            return Results.BadRequest("Fill in all required fields.");
        }

        if (request.Password.Length < 8)
        {
            return Results.BadRequest("Password must be at least 8 characters long.");
        }

        var emailExists = await dbContext.Users.AnyAsync(user => user.Email == email);
        if (emailExists)
        {
            return Results.Conflict("User with this email already exists.");
        }

        var owner = new User
        {
            FirstName = firstName,
            LastName = lastName,
            Email = email,
            Role = UserRole.Owner
        };
        owner.PasswordHash = passwordHasher.HashPassword(owner, request.Password);

        var salon = new Salon
        {
            Name = salonName,
            Owner = owner
        };

        dbContext.Users.Add(owner);
        dbContext.Salons.Add(salon);
        await dbContext.SaveChangesAsync();

        return Results.Created($"/api/auth/owners/{owner.Id}", new RegisterOwnerResponse(owner.Id, salon.Id));
    }

    private static async Task<IResult> Login(
        LoginRequest request,
        AppDbContext dbContext,
        IPasswordHasher<User> passwordHasher,
        IOptions<JwtOptions> jwtOptions)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(email) || string.IsNullOrWhiteSpace(request.Password))
        {
            return Results.BadRequest("Email and password are required.");
        }

        var user = await dbContext.Users
            .AsNoTracking()
            .Include(item => item.OwnedSalons)
            .Include(item => item.Employees)
            .FirstOrDefaultAsync(item => item.Email == email);
        if (user is null)
        {
            return Results.Unauthorized();
        }

        var passwordCheck = passwordHasher.VerifyHashedPassword(user, user.PasswordHash, request.Password);
        if (passwordCheck == PasswordVerificationResult.Failed)
        {
            return Results.Unauthorized();
        }

        int? salonId = null;
        if (user.Role == UserRole.Owner)
        {
            salonId = user.OwnedSalons.FirstOrDefault()?.Id;
        }
        else if (user.Role == UserRole.Employee)
        {
            salonId = await dbContext.Employees
                .AsNoTracking()
                .Where(employee => employee.UserId == user.Id)
                .Select(employee => (int?)employee.SalonId)
                .FirstOrDefaultAsync();
        }

        if (salonId is null)
        {
            return Results.BadRequest("User is not assigned to a salon.");
        }

        int? employeeId = null;
        string? staffKind = null;
        if (user.Role == UserRole.Employee)
        {
            var employee = await dbContext.Employees
                .AsNoTracking()
                .FirstOrDefaultAsync(e => e.UserId == user.Id);
            if (employee is not null)
            {
                employeeId = employee.Id;
                staffKind = employee.StaffKind.ToString();
            }
        }

        var token = CreateJwtToken(user, salonId.Value, employeeId, staffKind, jwtOptions.Value);

        return Results.Ok(new LoginResponse(
            token,
            user.Id,
            user.Role.ToString(),
            user.FirstName,
            user.LastName,
            salonId.Value,
            employeeId,
            staffKind));
    }

    private static string CreateJwtToken(
        User user,
        int salonId,
        int? employeeId,
        string? staffKind,
        JwtOptions options)
    {
        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(options.SecretKey));
        var credentials = new SigningCredentials(key, SecurityAlgorithms.HmacSha256);
        var expiresAt = DateTime.UtcNow.AddMinutes(options.AccessTokenMinutes);
        var claims = new List<Claim>
        {
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Role, user.Role.ToString()),
            new("salonId", salonId.ToString()),
            new(JwtRegisteredClaimNames.Email, user.Email),
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString())
        };

        if (employeeId.HasValue)
        {
            claims.Add(new Claim("employeeId", employeeId.Value.ToString()));
        }

        if (!string.IsNullOrEmpty(staffKind))
        {
            claims.Add(new Claim("staffKind", staffKind));
        }

        var token = new JwtSecurityToken(
            issuer: options.Issuer,
            audience: options.Audience,
            claims: claims,
            expires: expiresAt,
            signingCredentials: credentials);

        return new JwtSecurityTokenHandler().WriteToken(token);
    }

    private sealed record RegisterOwnerRequest(
        string FirstName,
        string LastName,
        string Email,
        string Password,
        string SalonName);

    private sealed record RegisterOwnerResponse(int OwnerId, int SalonId);

    private sealed record LoginRequest(string Email, string Password);

    private sealed record LoginResponse(
        string AccessToken,
        int UserId,
        string Role,
        string FirstName,
        string LastName,
        int SalonId,
        int? EmployeeId,
        string? StaffKind);
}
