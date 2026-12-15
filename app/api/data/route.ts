import { NextResponse } from "next/server";
import { who } from "@/lib/auth";
import { db } from "@/lib/db";
const no = () => NextResponse.json({ error: "locked" }, { status: 401 });
export async function GET() {
  if (!(await who())) return no();
  const [t, s, c] = await Promise.all([db().from("transactions").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }).limit(5000),
    db().from("settings").select("*").eq("id", 1).single(), db().from("employees").select("id,name,monthly_salary")]);
  if (t.error) return NextResponse.json({ error: t.error.message }, { status: 500 });
  return NextResponse.json({ transactions: t.data, settings: s.data, employees: c.data ?? [] });
}
export async function POST(req: Request) {
  const me = await who(); if (!me) return no();
  const b = await req.json(); const paise = Math.round(Number(b.amount) * 100);
  if (!b.date || !(paise > 0) || !b.category || !b.sid) return NextResponse.json({ error: "Date, amount and category are required" }, { status: 400 });
  const base = { date: b.date, category: b.category, description: b.description || null, notes: b.notes || null, created_by: me };
  let rows: any[];
  if (b.type === "Transfer") {
    if (!b.toAccount || b.toAccount === b.account) return NextResponse.json({ error: "Choose two different accounts" }, { status: 400 });
    const g = crypto.randomUUID();
    rows = [{ ...base, type: "Transfer", ledger: "Transfer", category: "Transfer", account: b.account, money_out: paise, transfer_group: g, dedupe_key: b.sid + ":out" },
            { ...base, type: "Transfer", ledger: "Transfer", category: "Transfer", account: b.toAccount, money_in: paise, transfer_group: g, dedupe_key: b.sid + ":in" }];
  } else rows = [{ ...base, type: b.type, ledger: b.ledger, account: b.account, money_in: b.type === "Income" ? paise : 0, money_out: b.type === "Expense" ? paise : 0,
    earned_revenue: Math.round(Number(b.earned || 0) * 100), advance_applied: Math.round(Number(b.applied || 0) * 100), dedupe_key: b.sid }];
  const r = await db().from("transactions").insert(rows);
  if (r.error) return NextResponse.json({ error: r.error.code === "23505" ? "Already saved (duplicate click ignored)" : r.error.message }, { status: r.error.code === "23505" ? 200 : 400 });
  return NextResponse.json({ ok: true });
}
export async function DELETE(req: Request) {
  if (!(await who())) return no();
  const id = new URL(req.url).searchParams.get("id"); if (!id) return NextResponse.json({ error: "id" }, { status: 400 });
  const { data } = await db().from("transactions").select("transfer_group").eq("id", id).single();
  const q = db().from("transactions").delete(); const r = data?.transfer_group ? await q.eq("transfer_group", data.transfer_group) : await q.eq("id", id);
  return r.error ? NextResponse.json({ error: r.error.message }, { status: 400 }) : NextResponse.json({ ok: true });
}
export async function PUT(req: Request) {
  if (!(await who())) return no();
  const b = await req.json(); const p = (x: any) => Math.round(Number(x || 0) * 100);
  const r = await db().from("settings").update({ opening_bank: p(b.bank), opening_cash: p(b.cash), opening_drawings: p(b.drawings) }).eq("id", 1);
  return r.error ? NextResponse.json({ error: r.error.message }, { status: 400 }) : NextResponse.json({ ok: true });
}
