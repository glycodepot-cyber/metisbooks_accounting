export function normalizeOrgLogoUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const localhostMatch = trimmed.match(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?(\/assets\/.+)$/i);
  if (localhostMatch) {
    return `/api${localhostMatch[1]}`;
  }
  if (trimmed.startsWith("/assets/")) {
    return `/api${trimmed}`;
  }
  return trimmed;
}

export function getOrgLogoUrl(): string | null {
  try {
    const raw = localStorage.getItem("df_org_data");
    if (raw) {
      const parsed = JSON.parse(raw);
      return normalizeOrgLogoUrl(parsed?.logoUrl);
    }
  } catch {
    // ignore storage errors
  }
  return null;
}
