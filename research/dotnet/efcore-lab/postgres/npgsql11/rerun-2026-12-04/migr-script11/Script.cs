// Tracker item T-184 (2026-12-04): the idempotent script, generated the way `dotnet ef migrations script --idempotent
// --output <file>` does it in EF Core 11.0.0. The tool passes MigrationsSqlGenerationOptions.Default | Idempotent
// (src/EFCore.Design/Design/OperationExecutor.cs), gets IMigrator from the context's services and calls
// GenerateScript(from, to, options) (src/EFCore.Design/Design/Internal/MigrationsOperations.cs), which adds the Script
// flag itself (src/EFCore.Relational/Migrations/Internal/Migrator.cs), and writes the result with
// File.WriteAllText(output, sql, Encoding.UTF8) (src/ef/Commands/MigrationsScriptCommand.cs), all at tag v11.0.0.
// Usage: MigrScript <output file>. Never connects to the database.
using System.Text;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Migr;

using var db = new AppDb();
var sql = db.GetService<IMigrator>().GenerateScript(null, null, MigrationsSqlGenerationOptions.Idempotent);
File.WriteAllText(args[0], sql, Encoding.UTF8);
Console.WriteLine($"[script] IMigrator ({db.GetService<IMigrator>().GetType().FullName}) wrote {args[0]}");
