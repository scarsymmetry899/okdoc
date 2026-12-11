import crypto from "node:crypto";

/** How long a new patient care link stays valid. OKDOC_SHARE_LINK_DAYS overrides the 30-day default. */
export function shareLinkTtlMs(): number {
  const raw = Number(process.env.OKDOC_SHARE_LINK_DAYS || "30");
  const days = Number.isFinite(raw) && raw >= 1 && raw <= 365 ? Math.floor(raw) : 30;
  return days * 24 * 60 * 60 * 1000;
}

export function freshShareExpiry(from = Date.now()): string {
  return new Date(from + shareLinkTtlMs()).toISOString();
}

export function shareLinkBlockReason(
  patient: {
    shareRevokedAt?: string;
    shareExpiresAt?: string;
    lastActivityAt?: string;
  },
  now = Date.now()
): "revoked" | "expired" | null {
  if (patient.shareRevokedAt) return "revoked";
  if (!patient.shareExpiresAt) return null;
  const explicit = Date.parse(patient.shareExpiresAt);
  if (!Number.isFinite(explicit)) return null;
  return explicit <= now ? "expired" : null;
}

export function newShareToken(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 12);
  const secret = crypto.randomBytes(12).toString("base64url");
  return `${slug ? `${slug}-` : ""}${secret}`;
}
