// Model version 2 (a copy of src/migr-model/v2.cs): `dotnet ef migrations add Initial` ran with src/migr-model/v1.cs
// copied here, `migrations add AddRating` with this version (sqlserver/run.sh).
namespace Migr;

public class Blog
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public int Rating { get; set; }
}
