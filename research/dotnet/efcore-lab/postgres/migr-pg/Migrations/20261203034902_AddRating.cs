using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Migr.Migrations
{
    /// <inheritdoc />
    public partial class AddRating : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "Rating",
                table: "Blogs",
                type: "integer",
                nullable: false,
                defaultValue: 0);
            // Lab hook (added by hand): a server-side pause when MIGR_PAUSE_IN=AddRating (AppDb.cs, LabPause).
            LabPause.Server(migrationBuilder, nameof(AddRating));
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "Rating",
                table: "Blogs");
        }
    }
}
