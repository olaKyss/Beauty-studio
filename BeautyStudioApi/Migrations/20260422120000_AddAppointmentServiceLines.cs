using BeautyStudioApi.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BeautyStudioApi.Migrations;

[DbContext(typeof(AppDbContext))]
[Migration("20260422120000_AddAppointmentServiceLines")]
public class AddAppointmentServiceLines : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable(
            name: "AppointmentServiceLines",
            columns: table => new
            {
                Id = table.Column<int>(type: "int", nullable: false)
                    .Annotation("SqlServer:Identity", "1, 1"),
                AppointmentId = table.Column<int>(type: "int", nullable: false),
                ServiceId = table.Column<int>(type: "int", nullable: false),
                Quantity = table.Column<int>(type: "int", nullable: false),
                UnitPrice = table.Column<decimal>(type: "decimal(10,2)", precision: 10, scale: 2, nullable: false),
                DurationMinutes = table.Column<int>(type: "int", nullable: false),
                SortOrder = table.Column<int>(type: "int", nullable: false),
            },
            constraints: table =>
            {
                table.PrimaryKey("PK_AppointmentServiceLines", x => x.Id);
                table.ForeignKey(
                    name: "FK_AppointmentServiceLines_Appointments_AppointmentId",
                    column: x => x.AppointmentId,
                    principalTable: "Appointments",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Cascade);
                table.ForeignKey(
                    name: "FK_AppointmentServiceLines_Services_ServiceId",
                    column: x => x.ServiceId,
                    principalTable: "Services",
                    principalColumn: "Id",
                    onDelete: ReferentialAction.Restrict);
            });

        migrationBuilder.CreateIndex(
            name: "IX_AppointmentServiceLines_AppointmentId",
            table: "AppointmentServiceLines",
            column: "AppointmentId");

        migrationBuilder.CreateIndex(
            name: "IX_AppointmentServiceLines_ServiceId",
            table: "AppointmentServiceLines",
            column: "ServiceId");

        migrationBuilder.Sql(
            """
            INSERT INTO AppointmentServiceLines (AppointmentId, ServiceId, Quantity, UnitPrice, DurationMinutes, SortOrder)
            SELECT a.Id, a.ServiceId, 1, a.TotalAmount, s.DurationMinutes, 0
            FROM Appointments a
            INNER JOIN Services s ON s.Id = a.ServiceId
            """);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropTable(name: "AppointmentServiceLines");
    }
}
