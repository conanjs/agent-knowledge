// A custom node:test reporter that prints one stable line per event, so runs on
// different Node.js versions can be compared line by line (the built-in spec and
// tap formats change between versions and carry durations).
function firstLine(err) {
  if (!err) return '';
  const e = err.cause ?? err;
  const code = e.code ? `${e.code}: ` : '';
  return (code + String(e.message ?? e)).split(/\r?\n/)[0];
}

export default async function* lines(source) {
  for await (const event of source) {
    const d = event.data ?? {};
    const pad = '  '.repeat(d.nesting ?? 0);
    switch (event.type) {
      case 'test:pass':
      case 'test:fail': {
        let extra = '';
        if (d.skip !== undefined) extra += ` skip=${JSON.stringify(d.skip)}`;
        if (d.todo !== undefined) extra += ` todo=${JSON.stringify(d.todo)}`;
        if (d.details?.type === 'suite') extra += ' [suite]';
        if (event.type === 'test:fail') {
          extra += ` failureType=${d.details?.error?.failureType}`;
          extra += ` error=${JSON.stringify(firstLine(d.details?.error))}`;
        }
        yield `${pad}${event.type === 'test:pass' ? 'pass' : 'FAIL'} ${d.name}${extra}\n`;
        break;
      }
      case 'test:diagnostic':
        yield `${pad}# ${d.message}\n`;
        break;
      case 'test:stdout':
        yield `stdout> ${String(d.message).replace(/\r?\n$/, '')}\n`;
        break;
      case 'test:stderr':
        yield `stderr> ${String(d.message).replace(/\r?\n$/, '')}\n`;
        break;
      case 'test:watch:drained':
        yield 'event test:watch:drained\n';
        break;
      case 'test:watch:restarted':
        yield 'event test:watch:restarted\n';
        break;
      case 'test:coverage': {
        const t = d.summary.totals;
        yield `coverage totals: lines ${t.coveredLinePercent.toFixed(2)}% branches ${t.coveredBranchPercent.toFixed(2)}% functions ${t.coveredFunctionPercent.toFixed(2)}%\n`;
        for (const f of d.summary.files) {
          yield `coverage file: ${f.path} lines ${f.coveredLinePercent.toFixed(2)}%\n`;
        }
        break;
      }
      default:
        break;
    }
  }
}
