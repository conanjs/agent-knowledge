using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using BenchmarkDotNet.Attributes;

// CS-P1, CS-P2, CS-P4, CS-P5, CS-P6, CS-P11, CS-P12. Inputs follow the doc's Evidence text.
public class Strings
{
    // CS-P1: two 37-character strings differing only in case (the lower-case one is returned unchanged by ToLower)
    private readonly string _lower = "abcdefghijklmnopqrstuvwxyz0123456789-";
    private string _upper;
    // CS-P2, CS-P12: a 1,000-character string without the prefix "/api" and without 'y'
    private string _long;
    // CS-P4: a three-placeholder template known only at run time; the result has 33 characters
    private string _template;
    private CompositeFormat _composite;
    // CS-P5: 32 bytes; CS-P6: 100 bytes
    private byte[] _bytes32, _bytes100;
    // CS-P11: a 15-character line
    private readonly string _line = "a,b;c,d;e,f;g,h";
    private static readonly char[] s_separators = [',', ';'];

    [GlobalSetup]
    public void Setup()
    {
        _upper = _lower.ToUpperInvariant();
        var sb = new StringBuilder();
        while (sb.Length < 1000) sb.Append("abcdefghijklmnopqrstuvwx");
        _long = sb.ToString(0, 1000);
        _template = string.Concat("Order {0} ", "shipped to {1} on {2}");
        _composite = CompositeFormat.Parse(_template);
        var rng = new Random(42);
        _bytes32 = new byte[32]; rng.NextBytes(_bytes32);
        _bytes100 = new byte[100]; rng.NextBytes(_bytes100);
    }

    [Benchmark] public bool P01_ToLowerEquals() => _upper.ToLower() == _lower.ToLower();
    [Benchmark] public bool P01_OrdinalIgnoreCase() => string.Equals(_upper, _lower, StringComparison.OrdinalIgnoreCase);

    [Benchmark] public bool P02_IndexOfOrdinalIsZero() => _long.IndexOf("/api", StringComparison.Ordinal) == 0;
    [Benchmark] public bool P02_StartsWithOrdinal() => _long.StartsWith("/api", StringComparison.Ordinal);

    [Benchmark] public string P04_StringFormat() => string.Format(CultureInfo.InvariantCulture, _template, 7, "Hue", DayOfWeek.Tuesday);
    [Benchmark] public string P04_CompositeFormat() => string.Format(CultureInfo.InvariantCulture, _composite, 7, "Hue", DayOfWeek.Tuesday);

    [Benchmark] public string P05_BitConverterReplace() => BitConverter.ToString(_bytes32).Replace("-", "");
    [Benchmark] public string P05_ConvertToHexString() => Convert.ToHexString(_bytes32);

    [Benchmark]
    public byte[] P06_CreateComputeHash()
    {
        using var sha = SHA256.Create();
        return sha.ComputeHash(_bytes100);
    }
    [Benchmark] public byte[] P06_HashData() => SHA256.HashData(_bytes100);

    [Benchmark] public string[] P11_SplitNewArray() => _line.Split(new[] { ',', ';' });
    [Benchmark] public string[] P11_SplitStaticArray() => _line.Split(s_separators);
    [Benchmark] public string[] P11_SplitCharParams() => _line.Split(',', ';');

    [Benchmark] public bool P12_ContainsString() => _long.Contains("y");
    [Benchmark] public bool P12_ContainsChar() => _long.Contains('y');
    [Benchmark] public bool P12_EqualsEmptyLiteral() => _long == "";
    [Benchmark] public bool P12_LengthIsZero() => _long.Length == 0;
}
