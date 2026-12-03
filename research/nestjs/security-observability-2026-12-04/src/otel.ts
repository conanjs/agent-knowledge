// OpenTelemetry Node SDK with every auto-instrumentation; a span processor of our own prints one line per finished span
// (name, kind, instrumentation scope), so no exporter package is needed.
import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';

const linePrinter = {
  onStart() {},
  onEnd(s: any) { console.log(`SPAN ${s.name} | kind=${s.kind} | scope=${s.instrumentationScope?.name}`); },
  forceFlush() { return Promise.resolve(); },
  shutdown() { return Promise.resolve(); },
};
export const sdk = new NodeSDK({
  serviceName: 'e2-lab',
  spanProcessors: [linePrinter as any],
  instrumentations: [getNodeAutoInstrumentations({ '@opentelemetry/instrumentation-fs': { enabled: false }, '@opentelemetry/instrumentation-dns': { enabled: false }, '@opentelemetry/instrumentation-net': { enabled: false } })],
});
sdk.start();
