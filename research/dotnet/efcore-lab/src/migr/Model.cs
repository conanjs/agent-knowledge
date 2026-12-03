// Model version 2: adds Rating; copied to src/migr/Model.cs before `dotnet ef migrations add AddRating`.
namespace Migr;

public class Blog
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public int Rating { get; set; }
}
