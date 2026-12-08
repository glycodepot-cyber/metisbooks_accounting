// Read auth state from localStorage (populated on OAuth callback redirect).
// Falls back to dev constants when no token is stored.
const stored = {
  token: localStorage.getItem("df_session_token"),
  locationId: localStorage.getItem("df_location_id"),
};

export const DEV_TOKEN = "test";
export const DEV_TENANT_ID = "default-clinic";
export const DEV_LOCATION_ID = "default-clinic";

export const SESSION_TOKEN = stored.token ?? DEV_TOKEN;
export const LOCATION_ID = stored.locationId ?? DEV_TENANT_ID;

const ORG_CACHE_KEYS = [
  "ms_invoices",
  "ms_quotations",
  "ms_purchase_orders",
  "df_products_cache",
  "df_votel_contacts",
];

function clearOrgCaches(): void {
  for (const key of ORG_CACHE_KEYS) {
    localStorage.removeItem(key);
  }
}

/**
 * Called once after login/signup/OAuth callback to persist the session for all future page loads.
 * Clears cached ERP data if switching to a different organization.
 */
export function persistSession(token: string, locationId: string, refreshToken?: string): void {
  const prevLocationId = localStorage.getItem("df_location_id");
  if (prevLocationId && prevLocationId !== locationId) {
    clearOrgCaches();
  }
  localStorage.setItem("df_session_token", token);
  localStorage.setItem("df_location_id", locationId);
  if (refreshToken) {
    localStorage.setItem("df_refresh_token", refreshToken);
  }
}

export function clearSession(): void {
  localStorage.removeItem("df_session_token");
  localStorage.removeItem("df_refresh_token");
  localStorage.removeItem("df_location_id");
  clearOrgCaches();
}
