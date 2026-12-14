// Startup validation for the Node runtime. Returns problems as text; never includes secret values.
import { kcbConfig } from "./kcb";
import { validAdminPath } from "./site";

export type Env = Record<string, string | undefined>;

export function validateConfig(env: Env): string[] {
  const problems: string[] = [];
  const need = (name: string) => { if (!env[name]) problems.push(`${name} is not set`); };
  need("DATABASE_URL"); need("JWT_SECRET");
  if (env.JWT_SECRET && Buffer.byteLength(env.JWT_SECRET) < 32) problems.push("JWT_SECRET must be at least 32 bytes");
  if (env.DATABASE_URL && !/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) problems.push("DATABASE_URL must be a postgres:// or postgresql:// URL");
  const production = env.NODE_ENV === "production";
  if (production && env.DATABASE_URL && !/localhost|127\.0\.0\.1/.test(env.DATABASE_URL) && /sslmode=disable/.test(env.DATABASE_URL))
    problems.push("DATABASE_URL must not disable TLS in production");
  // Object storage: the existing R2 bucket through its S3-compatible endpoint.
  if (!env.S3_ENDPOINT && !env.R2_ACCOUNT_ID) problems.push("set R2_ACCOUNT_ID (or S3_ENDPOINT) for object storage");
  for (const name of ["S3_BUCKET", "S3_ACCESS_KEY_ID", "S3_SECRET_ACCESS_KEY"]) need(name);
  const mode = env.PAYMENT_MODE || "disabled";
  if (!["kcb", "mock", "disabled"].includes(mode)) problems.push("PAYMENT_MODE must be kcb, mock or disabled");
  if (production && mode === "mock") problems.push("PAYMENT_MODE=mock is not allowed in production");
  if (mode === "kcb") { try { kcbConfig(env as any); } catch (error) { problems.push(`KCB configuration is invalid: ${(error as Error).message}`); } }
  if (production) {
    for (const name of ["RESEND_API_KEY", "EMAIL_FROM"]) if (!env[name]) problems.push(`${name} is not set (required in production)`);
  }
  for (const name of ["PUBLIC_SITE_URL", "ADMIN_PUBLIC_URL"]) {
    if (env[name]) { try { const u = new URL(env[name]!); if (u.protocol !== "https:" && production) problems.push(`${name} must be https in production`); } catch { problems.push(`${name} is not a valid URL`); } }
  }
  if (env.ADMIN_PATH && !validAdminPath(env.ADMIN_PATH))
    problems.push("ADMIN_PATH must look like /my-private-path (one segment, 3 to 64 letters, digits, - or _, and not a reserved name such as /api)");
  const hops = env.TRUSTED_PROXY_HOPS;
  if (hops !== undefined && !/^[0-3]$/.test(hops)) problems.push("TRUSTED_PROXY_HOPS must be 0, 1, 2 or 3");
  return problems;
}

export const s3ConfigFrom = (env: Env) => ({
  endpoint: env.S3_ENDPOINT || `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  bucket: env.S3_BUCKET!, accessKeyId: env.S3_ACCESS_KEY_ID!, secretAccessKey: env.S3_SECRET_ACCESS_KEY!,
});
