using BeautyStudioApi.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BeautyStudioApi.Migrations;

/// <inheritdoc />
[DbContext(typeof(AppDbContext))]
[Migration("20260323120000_EmployeeJobTitleInsteadOfType")]
public class EmployeeJobTitleInsteadOfType : Migration
{
    /// <inheritdoc />
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<string>(
            name: "JobTitle",
            table: "Employees",
            type: "nvarchar(200)",
            maxLength: 200,
            nullable: true);

        migrationBuilder.Sql(
            """
            UPDATE e
            SET JobTitle = et.Name
            FROM Employees e
            INNER JOIN EmployeeTypes et ON e.EmployeeTypeId = et.Id
            """);

        migrationBuilder.Sql(
            """
            UPDATE Employees
            SET JobTitle = N'Майстер'
            WHERE JobTitle IS NULL
            """);

        migrationBuilder.Sql("ALTER TABLE Employees ALTER COLUMN JobTitle nvarchar(200) NOT NULL");

        migrationBuilder.DropForeignKey(
            name: "FK_Employees_EmployeeTypes_EmployeeTypeId",
            table: "Employees");

        migrationBuilder.DropIndex(
            name: "IX_Employees_EmployeeTypeId",
            table: "Employees");

        migrationBuilder.DropColumn(
            name: "EmployeeTypeId",
            table: "Employees");
    }

    /// <inheritdoc />
    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn(
            name: "JobTitle",
            table: "Employees");

        migrationBuilder.AddColumn<int>(
            name: "EmployeeTypeId",
            table: "Employees",
            type: "int",
            nullable: false,
            defaultValue: 1);

        migrationBuilder.CreateIndex(
            name: "IX_Employees_EmployeeTypeId",
            table: "Employees",
            column: "EmployeeTypeId");

        migrationBuilder.AddForeignKey(
            name: "FK_Employees_EmployeeTypes_EmployeeTypeId",
            table: "Employees",
            column: "EmployeeTypeId",
            principalTable: "EmployeeTypes",
            principalColumn: "Id",
            onDelete: ReferentialAction.Restrict);
    }
}
