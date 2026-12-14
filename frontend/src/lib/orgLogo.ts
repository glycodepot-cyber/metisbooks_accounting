export function getOrgLogoUrl(fallback = "/logo.png"): string {
  try {
    const raw = localStorage.getItem("df_org_data");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.logoUrl === "string" && parsed.logoUrl.trim()) {
        return parsed.logoUrl.trim();
      }
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}
