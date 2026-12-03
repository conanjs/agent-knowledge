# T-64 natively on Windows: LookupBench with JMH 1.37 on the native Temurin 21.0.13.1+2.
# usage: t64-native.ps1 current|baseline <output file> ['extra JMH options in one string', e.g. '-f 1 -wi 0 -i 1 -r 100ms']
#   current  = research/java/service-practices/LookupBench.java (3 forks, 5 x 1 s warm-up and measurement, missPercent 0 and 50)
#   baseline = LookupBench.java at commit f55223b (2 forks, 2 x 300 ms warm-up, 3 x 300 ms measurement, hits only)
# The forked JVMs get the container run's heap plus -XX:+UseSerialGC -XX:ActiveProcessorCount=2: under bench.sh's
# --cpus=2 --memory=1g limits JDK 21 picked Serial and saw 2 CPUs; natively it would pick G1 and see 12.
# Windows has no CPU quota like --cpus=2 for a plain process, so the forks may still use other cores (GC is Serial, JIT 2 threads).
param([Parameter(Mandatory)][ValidateSet('current','baseline')][string]$Version, [Parameter(Mandatory)][string]$Out,
      [string]$JmhOptions = '')
$Jmh = @($JmhOptions -split '\s+' | Where-Object { $_ })
$b = 'D:\Company\labs-windows\native-java'
$java = "$b\jdk\jdk-21.0.13.1+2\bin\java.exe"
$d = "$b\t64\deps"
function Now { (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ') }
function Load {
  $cpu = (Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average
  $q = (Get-CimInstance Win32_PerfFormattedData_PerfOS_System).ProcessorQueueLength
  "cpu=$cpu% queue=$q"
}
& {
  "start $(Now) $(Load) version=$Version jmh-extra=$($Jmh -join ' ')"
  & $java -cp "$b\t64\classes-$Version;$d\*" org.openjdk.jmh.Main 'lab.LookupBench.*' -t 1 -foe true `
    -jvmArgsAppend '-Xms256m -Xmx256m -XX:+UseSerialGC -XX:ActiveProcessorCount=2' @Jmh
  "exit=$LASTEXITCODE end $(Now) $(Load)"
} *>&1 | Tee-Object -FilePath $Out
