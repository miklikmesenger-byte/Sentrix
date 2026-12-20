'use strict';
const {basename} = require('node:path').win32;

// Only share selected fields. Paths, OS error text, archive member names,
// usernames, settings and file contents stay out of the report.
function makeReport(reports, stopped) {
  if (!Array.isArray(reports) || reports.length === 0) throw Error('There are no results to export.');
  return JSON.stringify({
    exported: new Date().toISOString(),
    stopped: Boolean(stopped),
    note: 'Static indicators only. A scan does not verify safety.',
    files: reports.map(r => ({
      name: basename(r.path),
      status: r.error ? (r.status === 'excluded' ? 'excluded' : 'error')
        : r.archive?.partial ? 'partial' : r.status || 'legacy',
      format: r.format, size: r.size, bytesScanned: r.bytesScanned,
      sha256: r.sha256, risk: r.risk, indicators: r.indicators,
      archive: r.archive ? { checked:r.archive.checked, nested:r.archive.nested, skipped:r.archive.skipped, partial:r.archive.partial } : undefined
    })),
  },null,2)+'\n';
}
module.exports={makeReport};
