export function buildTeamsMediaUrl(path: string | null | undefined): string | null {
  if (!path || !path.trim()) return null;
  return `/api/teams/media?path=${encodeURIComponent(path.trim())}`;
}
