export function getReleaseState(manifest) {
  const unavailable = { status: 'unavailable', enabled: false, href: null };
  if (manifest?.schemaVersion !== 1) return unavailable;
  const windows = manifest.windows;
  if (windows?.status === 'unpublished') {
    return { status: 'unpublished', enabled: false, href: null };
  }
  if (windows?.status !== 'published' || windows.artifactVerified !== true) return unavailable;
  if (!Number.isSafeInteger(windows.sizeBytes) || windows.sizeBytes <= 0) return unavailable;
  if (typeof windows.sha256 !== 'string' || !/^[a-fA-F0-9]{64}$/.test(windows.sha256)) return unavailable;
  if (typeof windows.version !== 'string' || !/^\d+\.\d+\.\d+(?:-[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*)?$/.test(windows.version)) return unavailable;
  if (windows.filename !== 'StickBridge-Setup-Windows-x64.exe') return unavailable;
  // The version and artifact URL come from configuration; reject different hosts, paths, queries or fragments.
  const expectedUrl = `https://github.com/CaderCreates/stickbridge-downloads/releases/download/v${windows.version}/${windows.filename}`;
  if (windows.url !== expectedUrl) return unavailable;
  if (typeof windows.publishedAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(windows.publishedAt)) return unavailable;
  const published = new Date(windows.publishedAt);
  if (!Number.isFinite(published.getTime()) || published.toISOString().replace('.000Z', 'Z') !== windows.publishedAt) return unavailable;
  return {
    status: 'published', enabled: true, href: windows.url,
    filename: windows.filename, version: windows.version,
    sha256: windows.sha256, sizeBytes: windows.sizeBytes,
    publishedAt: windows.publishedAt
  };
}
