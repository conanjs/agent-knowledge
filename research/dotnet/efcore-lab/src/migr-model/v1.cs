// Model version 1: copied to src/migr/Model.cs by run.sh before `dotnet ef migrations add Initial`.
namespace Migr;

public class Blog
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
}
