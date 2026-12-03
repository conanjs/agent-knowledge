// Programmatic report, compact fields only.
const r = process.report.getReport();
console.log(JSON.stringify({ reportVersion: r.header.reportVersion, event: r.header.event, trigger: r.header.trigger,
  memoryLimit: r.javascriptHeap.memoryLimit, constrained_memory: r.resourceUsage.constrained_memory, hasEnv: 'environmentVariables' in r,
  hasNetworkInterfaces: 'networkInterfaces' in r.header, libuvTypes: r.libuv.map((h) => h.type), workers: r.workers.length }));
console.log('process.report.excludeEnv =', process.report.excludeEnv, '| directory =', JSON.stringify(process.report.directory), '| reportOnFatalError =', process.report.reportOnFatalError, '| reportOnUncaughtException =', process.report.reportOnUncaughtException);
