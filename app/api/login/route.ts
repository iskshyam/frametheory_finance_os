import { NextResponse } from "next/server";
import { makeToken, pinOk } from "@/lib/auth";
export async function POST(req: Request) {
  const { pin, name } = await req.json();
  if (!pinOk(String(pin ?? "")) || !String(name ?? "").trim()) return NextResponse.json({ error: "Wrong PIN or missing name" }, { status: 401 });
  const r = NextResponse.json({ ok: true });
  r.cookies.set("ft", makeToken(String(name).trim().slice(0, 40)), { httpOnly: true, secure: true, sameSite: "lax", maxAge: 30 * 86400, path: "/" });
  return r;
}
