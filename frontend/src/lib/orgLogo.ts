import { useEffect, useState } from "react";
import { getCurrentOrgSession } from "./api";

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

let cachedLogoUrl: string | null = null;
let hasLoadedFromDb = false;
let inFlightRequest: Promise<string | null> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function setOrgLogoUrl(url: string | null | undefined): void {
  cachedLogoUrl = normalizeOrgLogoUrl(url);
  hasLoadedFromDb = true;
  notifyListeners();
}

export async function fetchOrgLogoUrl(force = false): Promise<string | null> {
  if (hasLoadedFromDb && !force) {
    return cachedLogoUrl;
  }
  if (inFlightRequest && !force) {
    return inFlightRequest;
  }
  inFlightRequest = getCurrentOrgSession()
    .then((session) => {
      cachedLogoUrl = normalizeOrgLogoUrl(session?.organization?.logoUrl);
      hasLoadedFromDb = true;
      notifyListeners();
      return cachedLogoUrl;
    })
    .catch(() => cachedLogoUrl)
    .finally(() => {
      inFlightRequest = null;
    });
  return inFlightRequest;
}

export function getOrgLogoUrl(): string | null {
  if (!hasLoadedFromDb && !inFlightRequest) {
    void fetchOrgLogoUrl();
  }
  return cachedLogoUrl;
}

export function useOrgLogoUrl(): string | null {
  const [logoUrl, setLogoUrl] = useState<string | null>(() => getOrgLogoUrl());

  useEffect(() => {
    const update = () => setLogoUrl(cachedLogoUrl);
    listeners.add(update);
    if (!hasLoadedFromDb) {
      void fetchOrgLogoUrl();
    } else {
      update();
    }
    return () => {
      listeners.delete(update);
    };
  }, []);

  return logoUrl;
}
