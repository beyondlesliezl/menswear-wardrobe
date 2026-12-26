import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

export function getConfiguredPasscode(): string | null {
  const configured = process.env.WARDROBE_PASSCODE?.trim();
  return configured && configured.length > 0 ? configured : null;
}

export function verifyPasscodeValue(candidate: string | undefined | null): boolean {
  const configured = getConfiguredPasscode();
  if (!configured) return true;
  if (!candidate) return false;
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(configured, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isRequestUnlocked(req: NextRequest): boolean {
  const configured = getConfiguredPasscode();
  if (!configured) return true;
  const headerVal = req.headers.get("x-wardrobe-passcode")?.trim();
  const cookieVal = req.cookies.get("wardrobe_passcode")?.value?.trim();
  return verifyPasscodeValue(headerVal) || verifyPasscodeValue(cookieVal);
}

export function checkOptionalPasscode(req: NextRequest): NextResponse | null {
  if (isRequestUnlocked(req)) return null;
  return NextResponse.json(
    { error: "需要家庭访问口令（WARDROBE_PASSCODE）", code: "PASSCODE_REQUIRED" },
    { status: 401 }
  );
}
