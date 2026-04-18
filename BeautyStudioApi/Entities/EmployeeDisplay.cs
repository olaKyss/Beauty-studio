namespace BeautyStudioApi.Entities;

public static class EmployeeDisplay
{
    public static string GetFullName(Employee employee)
    {
        if (employee.User is not null)
        {
            return $"{employee.User.FirstName} {employee.User.LastName}".Trim();
        }

        return $"{employee.FirstName} {employee.LastName}".Trim();
    }
}
