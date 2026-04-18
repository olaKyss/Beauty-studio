using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BeautyStudioApi.Migrations
{
    /// <inheritdoc />
    public partial class AddEmployeeProfileAndStaffKind : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<int>(
                name: "UserId",
                table: "Employees",
                type: "int",
                nullable: true,
                oldClrType: typeof(int),
                oldType: "int");

            migrationBuilder.AddColumn<string>(
                name: "FirstName",
                table: "Employees",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<bool>(
                name: "IsBookable",
                table: "Employees",
                type: "bit",
                nullable: false,
                defaultValue: true);

            migrationBuilder.AddColumn<string>(
                name: "LastName",
                table: "Employees",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "Phone",
                table: "Employees",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "PhotoUrl",
                table: "Employees",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "StaffKind",
                table: "Employees",
                type: "nvarchar(50)",
                maxLength: 50,
                nullable: false,
                defaultValue: "Master");

            migrationBuilder.AddColumn<string>(
                name: "WorkEmail",
                table: "Employees",
                type: "nvarchar(256)",
                maxLength: 256,
                nullable: true);

            migrationBuilder.Sql(
                """
                UPDATE e
                SET e.FirstName = u.FirstName,
                    e.LastName = u.LastName,
                    e.WorkEmail = u.Email
                FROM Employees e
                INNER JOIN Users u ON e.UserId = u.Id
                WHERE e.UserId IS NOT NULL;
                """);

            migrationBuilder.Sql(
                """
                UPDATE Employees
                SET StaffKind = 'Master', IsBookable = 1
                WHERE StaffKind = '' OR StaffKind IS NULL;
                """);

            migrationBuilder.Sql(
                """
                IF NOT EXISTS (SELECT 1 FROM EmployeeTypes)
                BEGIN
                  SET IDENTITY_INSERT EmployeeTypes ON;
                  INSERT INTO EmployeeTypes (Id, Name, VisibleToClients) VALUES (1, N'Майстер', 1), (2, N'Адміністратор салону', 0);
                  SET IDENTITY_INSERT EmployeeTypes OFF;
                END
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FirstName",
                table: "Employees");

            migrationBuilder.DropColumn(
                name: "IsBookable",
                table: "Employees");

            migrationBuilder.DropColumn(
                name: "LastName",
                table: "Employees");

            migrationBuilder.DropColumn(
                name: "Phone",
                table: "Employees");

            migrationBuilder.DropColumn(
                name: "PhotoUrl",
                table: "Employees");

            migrationBuilder.DropColumn(
                name: "StaffKind",
                table: "Employees");

            migrationBuilder.DropColumn(
                name: "WorkEmail",
                table: "Employees");

            migrationBuilder.AlterColumn<int>(
                name: "UserId",
                table: "Employees",
                type: "int",
                nullable: false,
                defaultValue: 0,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);
        }
    }
}
