using BeautyStudioApi.Common;
using BeautyStudioApi.Data;
using BeautyStudioApi.Entities;
using BeautyStudioApi.Enums;
using BeautyStudioApi.Features.Auth;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using System.Security.Claims;

namespace BeautyStudioApi.Features.Employees;

public static class EmployeeManagementEndpoints
{
    private static readonly string[] AllowedPhotoExtensions = [".jpg", ".jpeg", ".png", ".webp"];

    public static IEndpointRouteBuilder MapEmployeeManagementEndpoints(this IEndpointRouteBuilder app)
    {
        var group = app.MapGroup("/api/admin/employees").RequireAuthorization("OwnerOnly");

        group.MapGet("", ListEmployees);
        group.MapGet("/{id:int}", GetEmployee);
        group.MapPost("", CreateEmployee);
        group.MapPut("/{id:int}", UpdateEmployee);
        group.MapDelete("/{id:int}", DeleteEmployee);
        group.MapPost("/{id:int}/photo", UploadPhoto)
            .DisableAntiforgery();

        return app;
    }

    private static async Task<IResult> ListEmployees(
        string? q,
        ClaimsPrincipal principal,
        AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var query = dbContext.Employees
            .AsNoTracking()
            .Where(e => e.SalonId == salonId.Value)
            .Include(e => e.User)
            .AsQueryable();

        if (!string.IsNullOrWhiteSpace(q))
        {
            var term = q.Trim().ToLowerInvariant();
            query = query.Where(e =>
                e.FirstName.ToLower().Contains(term)
                || e.LastName.ToLower().Contains(term)
                || e.JobTitle.ToLower().Contains(term)
                || (e.Phone != null && e.Phone.ToLower().Contains(term))
                || (e.WorkEmail != null && e.WorkEmail.ToLower().Contains(term))
                || (e.User != null && e.User.Email.ToLower().Contains(term)));
        }

        var list = await query
            .OrderBy(e => e.LastName)
            .ThenBy(e => e.FirstName)
            .ToListAsync();

        return Results.Ok(list.Select(ToListItem).ToList());
    }

    private static async Task<IResult> GetEmployee(int id, ClaimsPrincipal principal, AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var entity = await dbContext.Employees
            .AsNoTracking()
            .Include(e => e.User)
            .FirstOrDefaultAsync(e => e.Id == id && e.SalonId == salonId.Value);
        if (entity is null)
        {
            return Results.NotFound();
        }

        return Results.Ok(ToDetail(entity));
    }

    private static async Task<IResult> CreateEmployee(
        CreateEmployeeBody request,
        ClaimsPrincipal principal,
        AppDbContext dbContext,
        IPasswordHasher<User> passwordHasher)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var firstName = request.FirstName.Trim();
        var lastName = request.LastName.Trim();
        if (string.IsNullOrWhiteSpace(firstName) || string.IsNullOrWhiteSpace(lastName))
        {
            return Results.BadRequest("First name and last name are required.");
        }

        var jobTitle = (request.JobTitle ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(jobTitle))
        {
            return Results.BadRequest("Job title is required.");
        }

        if (jobTitle.Length > 200)
        {
            return Results.BadRequest("Job title is too long (max 200 characters).");
        }

        if (!UaPhoneNormalizer.TryNormalizeOptional(request.Phone, out var phoneNormalized, out var phoneError))
        {
            return Results.BadRequest(phoneError);
        }

        var employee = new Employee
        {
            SalonId = salonId.Value,
            JobTitle = jobTitle,
            StaffKind = request.StaffKind,
            IsBookable = request.IsBookable,
            FirstName = firstName,
            LastName = lastName,
            Phone = phoneNormalized,
            WorkEmail = string.IsNullOrWhiteSpace(request.WorkEmail) ? null : request.WorkEmail.Trim().ToLowerInvariant(),
            UserId = null
        };

        if (request.CreateLogin is true)
        {
            if (string.IsNullOrWhiteSpace(request.Email) || string.IsNullOrWhiteSpace(request.Password))
            {
                return Results.BadRequest("Email and password are required when creating login.");
            }

            if (request.Password!.Length < 8)
            {
                return Results.BadRequest("Password must be at least 8 characters long.");
            }

            var email = request.Email.Trim().ToLowerInvariant();
            var emailTaken = await dbContext.Users.AnyAsync(u => u.Email == email);
            if (emailTaken)
            {
                return Results.Conflict("User with this email already exists.");
            }

            var user = new User
            {
                FirstName = firstName,
                LastName = lastName,
                Email = email,
                Role = UserRole.Employee
            };
            user.PasswordHash = passwordHasher.HashPassword(user, request.Password!);
            dbContext.Users.Add(user);
            await dbContext.SaveChangesAsync();

            employee.UserId = user.Id;
            employee.WorkEmail ??= email;
        }

        dbContext.Employees.Add(employee);
        await dbContext.SaveChangesAsync();

        return Results.Created($"/api/admin/employees/{employee.Id}", new { employee.Id });
    }

    private static async Task<IResult> UpdateEmployee(
        int id,
        UpdateEmployeeBody request,
        ClaimsPrincipal principal,
        AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var entity = await dbContext.Employees
            .Include(e => e.User)
            .FirstOrDefaultAsync(e => e.Id == id && e.SalonId == salonId.Value);
        if (entity is null)
        {
            return Results.NotFound();
        }

        var jobTitle = (request.JobTitle ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(jobTitle))
        {
            return Results.BadRequest("Job title is required.");
        }

        if (jobTitle.Length > 200)
        {
            return Results.BadRequest("Job title is too long (max 200 characters).");
        }

        if (!UaPhoneNormalizer.TryNormalizeOptional(request.Phone, out var phoneNormalized, out var phoneError))
        {
            return Results.BadRequest(phoneError);
        }

        entity.FirstName = request.FirstName.Trim();
        entity.LastName = request.LastName.Trim();
        entity.Phone = phoneNormalized;
        entity.WorkEmail = string.IsNullOrWhiteSpace(request.WorkEmail) ? null : request.WorkEmail.Trim().ToLowerInvariant();
        entity.JobTitle = jobTitle;
        entity.StaffKind = request.StaffKind;
        entity.IsBookable = request.IsBookable;

        if (entity.User is not null)
        {
            entity.User.FirstName = entity.FirstName;
            entity.User.LastName = entity.LastName;
        }

        await dbContext.SaveChangesAsync();
        return Results.NoContent();
    }

    private static async Task<IResult> DeleteEmployee(int id, ClaimsPrincipal principal, AppDbContext dbContext)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var entity = await dbContext.Employees
            .Include(e => e.User)
            .FirstOrDefaultAsync(e => e.Id == id && e.SalonId == salonId.Value);
        if (entity is null)
        {
            return Results.NotFound();
        }

        var hasAppointments = await dbContext.Appointments.AnyAsync(a => a.EmployeeId == id);
        if (hasAppointments)
        {
            return Results.BadRequest("Неможливо видалити співробітника, з яким пов’язані записи в календарі.");
        }

        var schedules = await dbContext.Schedules.Where(s => s.EmployeeId == id).ToListAsync();
        if (schedules.Count > 0)
        {
            dbContext.Schedules.RemoveRange(schedules);
        }

        dbContext.Employees.Remove(entity);
        if (entity.UserId is not null && entity.User is not null)
        {
            dbContext.Users.Remove(entity.User);
        }
        await dbContext.SaveChangesAsync();
        return Results.NoContent();
    }

    private static string? ResolveImageStorageExtension(IFormFile file)
    {
        var fromName = Path.GetExtension(file.FileName).ToLowerInvariant();
        if (!string.IsNullOrEmpty(fromName))
        {
            if (fromName is ".jfif" or ".jpe")
            {
                return ".jpg";
            }

            if (AllowedPhotoExtensions.Contains(fromName))
            {
                return fromName;
            }
        }

        return file.ContentType?.ToLowerInvariant() switch
        {
            "image/jpeg" or "image/jpg" or "image/pjpeg" => ".jpg",
            "image/png" or "image/x-png" => ".png",
            "image/webp" => ".webp",
            _ => null
        };
    }

    private static async Task<IResult> UploadPhoto(
        int id,
        HttpRequest request,
        ClaimsPrincipal principal,
        AppDbContext dbContext,
        IWebHostEnvironment env,
        CancellationToken cancellationToken)
    {
        var salonId = principal.GetSalonId();
        if (salonId is null)
        {
            return Results.Forbid();
        }

        var entity = await dbContext.Employees
            .FirstOrDefaultAsync(e => e.Id == id && e.SalonId == salonId.Value);
        if (entity is null)
        {
            return Results.NotFound();
        }

        if (!request.HasFormContentType)
        {
            return Results.BadRequest("Expected multipart file upload.");
        }

        IFormCollection form;
        try
        {
            form = await request.ReadFormAsync(cancellationToken);
        }
        catch (Exception ex)
        {
            return Results.BadRequest($"Не вдалося прочитати multipart-форму: {ex.Message}");
        }

        var file = form.Files.GetFile("file") ?? form.Files.FirstOrDefault();
        if (file is null || file.Length == 0)
        {
            return Results.BadRequest("Файл не передано. Очікується поле form-data з іменем «file».");
        }

        if (file.Length > 5 * 1024 * 1024)
        {
            return Results.BadRequest("File is empty or too large (max 5MB).");
        }

        var ext = ResolveImageStorageExtension(file);
        if (string.IsNullOrEmpty(ext))
        {
            return Results.BadRequest(
                "Дозволені формати: JPEG, PNG, WebP. Якщо фото з телефону — збережіть як JPEG або PNG (HEIC у браузері часто не підтримується).");
        }

        var webRoot = env.WebRootPath ?? Path.Combine(env.ContentRootPath, "wwwroot");
        var uploadsDir = Path.Combine(webRoot, "uploads", "employees");
        Directory.CreateDirectory(uploadsDir);

        foreach (var pattern in new[] { ".jpg", ".jpeg", ".png", ".webp" })
        {
            var oldPath = Path.Combine(uploadsDir, $"{id}{pattern}");
            if (File.Exists(oldPath))
            {
                File.Delete(oldPath);
            }
        }

        var fileName = $"{id}{ext}";
        var physicalPath = Path.Combine(uploadsDir, fileName);
        await using (var stream = File.OpenWrite(physicalPath))
        {
            await file.CopyToAsync(stream);
        }

        entity.PhotoUrl = $"/uploads/employees/{fileName}";
        await dbContext.SaveChangesAsync();

        return Results.Ok(new { photoUrl = entity.PhotoUrl });
    }

    private static EmployeeListItemResponse ToListItem(Employee e) =>
        new(
            e.Id,
            e.FirstName,
            e.LastName,
            e.Phone,
            e.WorkEmail,
            e.User?.Email,
            e.StaffKind.ToString(),
            e.IsBookable,
            e.PhotoUrl,
            e.JobTitle,
            e.UserId);

    private static EmployeeDetailResponse ToDetail(Employee e) =>
        new(
            e.Id,
            e.FirstName,
            e.LastName,
            e.Phone,
            e.WorkEmail,
            e.User?.Email,
            e.StaffKind.ToString(),
            e.IsBookable,
            e.PhotoUrl,
            e.JobTitle,
            e.UserId);

    private sealed record EmployeeListItemResponse(
        int Id,
        string FirstName,
        string LastName,
        string? Phone,
        string? WorkEmail,
        string? LoginEmail,
        string StaffKind,
        bool IsBookable,
        string? PhotoUrl,
        string JobTitle,
        int? UserId);

    private sealed record EmployeeDetailResponse(
        int Id,
        string FirstName,
        string LastName,
        string? Phone,
        string? WorkEmail,
        string? LoginEmail,
        string StaffKind,
        bool IsBookable,
        string? PhotoUrl,
        string JobTitle,
        int? UserId);

    private sealed record CreateEmployeeBody(
        string FirstName,
        string LastName,
        string? Phone,
        string? WorkEmail,
        string? JobTitle,
        StaffKind StaffKind,
        bool IsBookable,
        bool? CreateLogin,
        string? Email,
        string? Password);

    private sealed record UpdateEmployeeBody(
        string FirstName,
        string LastName,
        string? Phone,
        string? WorkEmail,
        string? JobTitle,
        StaffKind StaffKind,
        bool IsBookable);
}
