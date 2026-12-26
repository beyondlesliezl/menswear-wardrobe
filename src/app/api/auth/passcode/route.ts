import { NextResponse, type NextRequest } from "next/server";
import {
  getConfiguredPasscode,
  isRequestUnlocked,
  verifyPasscodeValue,
} from "@/lib/auth/optional-passcode";

export async function GET(req: NextRequest) {
  const required = Boolean(getConfiguredPasscode());
  const unlocked = isRequestUnlocked(req);
  return NextResponse.json({ required, unlocked });
}

export async function POST(req: NextRequest) {
  const configured = getConfiguredPasscode();
  if (!configured) {
    return NextResponse.json({ required: false, unlocked: true });
  }

  const body = (await req.json().catch(() => ({}))) as { passcode?: string };
  const candidate = typeof body.passcode === "string" ? body.passcode.trim() : "";

  if (!verifyPasscodeValue(candidate)) {
    return NextResponse.json(
      { error: "口令不正确，请重试", code: "INVALID_PASSCODE" },
      { status: 401 }
    );
  }

  const res = NextResponse.json({ required: true, unlocked: true });
  res.cookies.set("wardrobe_passcode", configured, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  return res;
}
