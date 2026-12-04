namespace Lib;

public interface IMeasurement
{
    public static double ToMeters(double centimeters) => centimeters / 100;
    public static string Unit => "m";
#if STATIC_FIELD
    public static int Calls;
#endif
#if INSTANCE_DEFAULT
    double Describe() => 0;
#endif
#if STATIC_ABSTRACT
    static abstract IMeasurement Create();
#endif
#if STATIC_VIRTUAL
    static virtual string Name() => "measurement";
#endif
#if PROTECTED_STATIC
    protected static double Half(double x) => x / 2;
#endif
}
