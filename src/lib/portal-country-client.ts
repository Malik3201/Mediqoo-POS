"use client";

import { useEffect, useState } from "react";
import { getCachedPortalMe } from "@/lib/portal-cache";
import {
  getAdminCountryProfile,
  normalizeCountryCode,
  type AdminCountryProfile,
  type CountryCode,
} from "@/lib/country";

export function getActivePortalCountryCode(override?: unknown): CountryCode {
  if (override) return normalizeCountryCode(override);
  const me = getCachedPortalMe();
  return normalizeCountryCode(me?.country_code);
}

export function getActivePortalCountryProfile(override?: unknown): AdminCountryProfile {
  return getAdminCountryProfile(getActivePortalCountryCode(override));
}

export function formatPortalMoney(
  value: number | null | undefined,
  countryOverride?: unknown
): string {
  const profile = getActivePortalCountryProfile(countryOverride);
  const num = Number(value || 0);
  const safe = Number.isFinite(num) ? num : 0;
  if (profile.code === "GH") {
    const neg = safe < 0;
    const abs = Math.abs(safe);
    return `${neg ? "-" : ""}${profile.currencySymbol} ${abs.toLocaleString(profile.locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `Rs ${Math.round(safe).toLocaleString("en-PK")}`;
}

export function formatPortalShortMoney(
  value: number | null | undefined,
  countryOverride?: unknown
): string {
  const n = Number(value || 0);
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}k`;
  const profile = getActivePortalCountryProfile(countryOverride);
  if (profile.code === "GH") return n.toFixed(2);
  return `${Math.round(n)}`;
}

export function formatPortalDateTime(
  iso: string | null | undefined,
  tzOverride?: string,
  countryOverride?: unknown,
  includeYear = false
): string {
  if (!iso) return "—";
  const profile = getActivePortalCountryProfile(countryOverride);
  try {
    return new Date(iso).toLocaleString(profile.locale, {
      timeZone: tzOverride || profile.timezone,
      day: "2-digit",
      month: "short",
      ...(includeYear ? { year: "numeric" } : {}),
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return String(iso);
  }
}

export function formatPortalDate(
  iso: string | null | undefined,
  tzOverride?: string,
  countryOverride?: unknown
): string {
  if (!iso) return "—";
  const profile = getActivePortalCountryProfile(countryOverride);
  try {
    return new Date(iso).toLocaleDateString(profile.locale, {
      timeZone: tzOverride || profile.timezone,
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(iso);
  }
}

export function formatPortalTime(
  iso: string | null | undefined,
  tzOverride?: string,
  countryOverride?: unknown
): string {
  if (!iso) return "Live";
  const profile = getActivePortalCountryProfile(countryOverride);
  try {
    return new Date(iso).toLocaleTimeString(profile.locale, {
      timeZone: tzOverride || profile.timezone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return String(iso);
  }
}

export function usePortalCountry(): AdminCountryProfile {
  const [code, setCode] = useState<CountryCode>(() => getActivePortalCountryCode());

  useEffect(() => {
    const sync = (e?: Event) => {
      const detailCode = (e as CustomEvent<{ country_code?: string }> | undefined)?.detail
        ?.country_code;
      setCode(getActivePortalCountryCode(detailCode));
    };
    sync();
    window.addEventListener("aivrasol:country-updated", sync);
    window.addEventListener("aivrasol:pharmacy-meta", sync);
    return () => {
      window.removeEventListener("aivrasol:country-updated", sync);
      window.removeEventListener("aivrasol:pharmacy-meta", sync);
    };
  }, []);

  return getAdminCountryProfile(code);
}
