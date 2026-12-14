import assert from "node:assert/strict";
import { test } from "node:test";
import { Hono } from "hono";
import { SignJWT } from "jose";
import worker from "../src/worker";

const secret = "test-only-secret-at-least-thirty-two-bytes";
const seller = { id: 2, name: "Seller", role: "seller", status: "active", phone: "254712345678", email: "seller@example.test", created_at: new Date() };
const listing = { id: 1, seller_id: 2, seller, title: "Farm near Njoro", status: "live", expires_at: new Date(Date.now() + 86400000), parcel_no: "TEST/123" };

// Exercise the actual route and auth handlers with isolated database/storage fixtures.
// Infrastructure middleware (Prisma connections, rate limits, assets) is excluded.
async function fixture(role: string | null = "buyer") {
  const current = role ? { ...seller, id: role === "seller" ? 2 : 3, role } : null;
  const saved: any[] = [], uploads: string[] = [];
  const db = {
    user: {
      findUnique: async () => current,
      update: async ({ where, data }: any) => { assert.equal(where.id, current?.id); return Object.assign(current!, data); },
    },
    listing: {
      findUnique: async () => listing, findFirst: async () => listing,
      update: async () => listing,
      create: async ({ data }: any) => { saved.push(data); return { id: 1 }; },
    },
    // No onboarding application rows: this fixture's seller is a legacy account, covered by the default grace policy.
    sellerApplication: { findUnique: async () => null },
    surveyorApplication: { findUnique: async () => null },
    listingFile: { findMany: async () => [] },
    favourite: { findUnique: async () => null },
    enquiry: {
      findFirst: async () => null,
      create: async ({ data }: any) => { saved.push(data); return { id: 1 }; },
      findMany: async () => [{ id: 1, status: "pending", message: "Can we visit?", listing }],
    },
  };
  const app = new Hono<any>();
  app.use("*", async (c, next) => { c.set("db", db); c.set("user", null); await next(); });
  for (const route of worker.routes) {
    if (["/api/config", "/api/listings", "/api/listings/:id", "/api/enquiries", "/api/enquiries/sent", "/api/auth/contact"].includes(route.path))
      app.on(route.method, route.path, route.handler as any);
  }
  const token = current ? await new SignJWT({ uid: current.id }).setProtectedHeader({ alg: "HS256" }).sign(new TextEncoder().encode(secret)) : null;
  const request = (path: string, init: RequestInit = {}) => app.request("/api" + path, {
    ...init, headers: { ...(token ? { Cookie: `ss_token=${token}` } : {}), "X-Requested-With": "shamba", ...init.headers },
  }, { JWT_SECRET: secret, UPLOADS: { put: async (key: string) => uploads.push(key), delete: async () => {} } });
  return { request, saved, uploads, db };
}
function listingForm(count: number) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ title: "Farm near Njoro", description: "A spacious farm with water and road access.", price: "2500000", size_acres: "5", county: "Nakuru", subcounty: "Njoro", parcel_no: "TEST/123", declare: "on" })) form.set(key, value);
  for (const name of ["title_deed", "search_doc", "seller_id"]) form.set(name, new File(["%PDF-1.4 test"], "document.pdf", { type: "application/pdf" }));
  for (let i = 0; i < count; i++) form.append("photos", new File([new Uint8Array([255, 216, 255, 224])], `photo-${i}.jpg`, { type: "image/jpeg" }));
  return form;
}
test("config and upload endpoint enforce three photos and retain the fifteen-photo maximum", async () => {
  const config = await fixture();
  assert.equal((await (await config.request("/config")).json() as any).minPhotos, 3);
  for (const count of [0, 1, 2, 3, 15, 16]) {
    const f = await fixture("seller");
    const response = await f.request("/listings", { method: "POST", body: listingForm(count) });
    assert.equal(response.status, count >= 3 && count <= 15 ? 201 : 400, `${count} photos`);
    if (count < 3) assert.match((await response.json() as any).error, /at least 3 photos/);
    assert.equal(f.saved.length, count >= 3 && count <= 15 ? 1 : 0);
    if (count < 3 || count > 15) assert.equal(f.uploads.length, 0);
  }
});
test("signed-in accounts of any kind can see both seller contact details; guests cannot", async () => {
  for (const role of [null, "buyer", "surveyor"]) {
    const f = await fixture(role);
    const response = await f.request("/listings/1");
    assert.equal(response.status, 200);
    const data: any = await response.json();
    assert.equal(data.listing.seller_phone, role ? seller.phone : null);
    assert.equal(data.listing.seller_email, role ? seller.email : null);
    assert.equal(data.listing.seller, undefined);
  }
});
test("pending enquiries include direct contact details and a buyer can send an enquiry", async () => {
  const f = await fixture();
  const sent: any = await (await f.request("/enquiries/sent")).json();
  assert.equal(sent.enquiries[0].seller_phone, seller.phone);
  assert.equal(sent.enquiries[0].seller_email, seller.email);
  const response = await f.request("/enquiries", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listing_id: 1, message: "Can we arrange a visit?" }) });
  assert.equal(response.status, 201);
  assert.deepEqual(f.saved[0], { listing_id: 1, buyer_id: 3, message: "Can we arrange a visit?" });
});
test("sellers can save or remove their phone; invalid numbers and unauthorized updates are rejected", async () => {
  for (const [role, phone, status] of [["seller", "0712345678", 200], ["seller", "", 200], ["seller", "123", 400], ["buyer", "0712345678", 403], [null, "0712345678", 401]] as const) {
    const f = await fixture(role);
    const response = await f.request("/auth/contact", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, id: 999 }) });
    assert.equal(response.status, status);
    if (status === 200) assert.equal((await response.json() as any).user.phone, phone ? "254712345678" : null);
  }
  const f = await fixture("seller");
  f.db.user.update = async () => { throw { code: "P2002" }; };
  const duplicate = await f.request("/auth/contact", { method: "PUT", body: JSON.stringify({ phone: "0712345678" }) });
  assert.equal(duplicate.status, 409);
});
