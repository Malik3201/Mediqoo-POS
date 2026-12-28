export type CountryCode = "PK" | "GH";

export interface AdminCountryProfile {
  code: CountryCode;
  name: string;
  profileVersion: number;
  currencyCode: string;
  currencySymbol: string;
  currencyMinorUnits: number;
  locale: string;
  timezone: string;
  callingCode: string;
  fiscalIntegration: "fbr" | "none";
  catalogNamespace: string;
  catalogStatus: "available" | "pending_import";
  taxComplianceStatus: "integrated" | "non_fiscal_pending_verification";
  taxReferenceNote: string;
  labels: {
    creditAccount: string;
    creditPayment: string;
    creditShort: string;
    supplierPurchase: string;
    supplierAccounts: string;
    inventoryStock: string;
  };
}

export const ADMIN_COUNTRY_PROFILES: Record<CountryCode, AdminCountryProfile> = {
  PK: {
    code: "PK",
    name: "Pakistan",
    profileVersion: 1,
    currencyCode: "PKR",
    currencySymbol: "Rs",
    currencyMinorUnits: 2,
    locale: "en-PK",
    timezone: "Asia/Karachi",
    callingCode: "92",
    fiscalIntegration: "fbr",
    catalogNamespace: "pk-medicines",
    catalogStatus: "available",
    taxComplianceStatus: "integrated",
    taxReferenceNote: "Existing Pakistan FBR / PRAL integration.",
    labels: {
      creditAccount: "Customer Khata",
      creditPayment: "Khata Payment",
      creditShort: "Khata",
      supplierPurchase: "Maal Purchase / GRN",
      supplierAccounts: "Supplier Ledger",
      inventoryStock: "Inventory / Stock",
    },
  },
  GH: {
    code: "GH",
    name: "Ghana",
    profileVersion: 1,
    currencyCode: "GHS",
    currencySymbol: "GH₵",
    currencyMinorUnits: 2,
    locale: "en-GH",
    timezone: "Africa/Accra",
    callingCode: "233",
    fiscalIntegration: "none",
    catalogNamespace: "gh-medicines",
    catalogStatus: "pending_import",
    taxComplianceStatus: "non_fiscal_pending_verification",
    taxReferenceNote:
      "GRA Act 1151 (effective 2026-01-01): VAT 15%, NHIL 2.5%, GETFund 2.5% (20% non-cascading; COVID-19 levy abolished). Essential medicines (HS Ch. 30) exempt. E-VAT API postponed / NOT integrated.",
    labels: {
      creditAccount: "Customer Credit Account",
      creditPayment: "Customer Payment",
      creditShort: "Customer Credit",
      supplierPurchase: "Supplier Purchase / Goods Receipt",
      supplierAccounts: "Supplier Accounts / Payables",
      inventoryStock: "Inventory / Stock",
    },
  },
};

export function normalizeCountryCode(raw: unknown): CountryCode {
  return String(raw ?? "").trim().toUpperCase() === "GH" ? "GH" : "PK";
}

export function getAdminCountryProfile(raw: unknown): AdminCountryProfile {
  return ADMIN_COUNTRY_PROFILES[normalizeCountryCode(raw)];
}

export function listAdminCountryProfiles(): AdminCountryProfile[] {
  return [ADMIN_COUNTRY_PROFILES.PK, ADMIN_COUNTRY_PROFILES.GH];
}

export function formatPortalCurrency(value: number, rawCountryCode?: unknown): string {
  const profile = getAdminCountryProfile(rawCountryCode);
  const safe = Number.isFinite(Number(value)) ? Number(value) : 0;
  const neg = safe < 0;
  const abs = Math.abs(safe);
  if (profile.code === "GH") {
    return `${neg ? "-" : ""}${profile.currencySymbol} ${abs.toLocaleString(profile.locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  }
  const isWhole = Math.abs(abs - Math.round(abs)) < 0.005;
  return `${neg ? "-" : ""}${profile.currencySymbol} ${abs.toLocaleString(profile.locale, {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: isWhole ? 0 : 2,
  })}`;
}
