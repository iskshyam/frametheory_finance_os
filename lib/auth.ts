import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
const sig = (v: string) => createHmac("sha256", process.env.SESSION_SECRET || "").update(v).digest("hex");
export const makeToken = (name: string) => { const p = Buffer.from(JSON.stringify({ n: name, e: Date.now() + 30 * 864e5 })).toString("base64url"); return `${p}.${sig(p)}`; };
export async function who(): Promise<string | null> {
  const t = (await cookies()).get("ft")?.value; if (!t || !process.env.SESSION_SECRET) return null;
  const [p, s] = t.split("."); if (!p || !s) return null;
  const a = Buffer.from(s), b = Buffer.from(sig(p)); if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const d = JSON.parse(Buffer.from(p, "base64url").toString()); return d.e > Date.now() ? d.n : null;
}
export const pinOk = (pin: string) => { const a = Buffer.from(pin), b = Buffer.from(process.env.APP_PIN || "\u0000x"); return a.length === b.length && timingSafeEqual(a, b); };
