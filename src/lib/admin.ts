import { cookies } from "next/headers";

const ADMIN_COOKIE_NAME = "admin_session";

export async function readAdminCookie(): Promise<string | undefined> {
  const store = await cookies();
  const cookie = store.get(ADMIN_COOKIE_NAME);
  return cookie?.value;
}

export async function isAdmin(): Promise<boolean> {
  const envToken = process.env.ADMIN_TOKEN;
  if (!envToken) return false;
  const cookieToken = await readAdminCookie();
  return typeof cookieToken === "string" && cookieToken === envToken;
}

export function getAdminCookieName(): string {
  return ADMIN_COOKIE_NAME;
}

