// Model version 3: adds Url but no migration is added for it (the pending-model-changes check).
namespace Migr;

public class Blog
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public int Rating { get; set; }
    public string? Url { get; set; }
}
