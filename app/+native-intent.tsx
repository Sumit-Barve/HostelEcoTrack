// Internal route groups are selected by the authenticated stack, never by an external URL.
export function redirectSystemPath({ path }: { path: string | null }) {
  if (!path) return null;
  try {
    const route = decodeURIComponent(path.split(/[?#]/, 1)[0]);
    if (/\((?:hosteller|warden|messadmin|nonhosteller|staffleader)\)/i.test(route)) return null;
    return path;
  } catch {
    return null;
  }
}
