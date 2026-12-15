"use client";
import { useEffect, useState, useCallback } from "react";
import { summarise, type Tx } from "@/lib/engine";
const ACC = ["Business Bank", "Business Cash", "Owner Drawings (Hand)"];
const INC = ["Client Advance", "Client Final Payment", "Other Business Income"];
const EXP = ["Salary", "Office Rent", "Software & Subscriptions", "Travel", "Equipment", "Marketing", "Utilities", "Other Business Expense"];
const PERS = ["Home Support", "Food & Personal", "Shopping", "Medical", "Other Personal Expense"];
const inr = (p: number) => (p < 0 ? "-" : "") + "₹" + (Math.abs(p) / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const blank = () => ({ sid: crypto.randomUUID(), date: today(), type: "Expense", ledger: "Business", category: "Other Business Expense", account: "Business Bank", toAccount: "Business Cash", amount: "", earned: "", applied: "", description: "", notes: "" });
export default function Home() {
  const [d, setD] = useState<any>(null); const [locked, setLocked] = useState(false); const [msg, setMsg] = useState(""); const [open, setOpen] = useState(false);
  const [f, setF] = useState(blank()); const [pin, setPin] = useState(""); const [name, setName] = useState("");
  const load = useCallback(async () => { const r = await fetch("/api/data"); if (r.status === 401) { setLocked(true); return; } const j = await r.json(); if (j.error) setMsg(j.error); else { setLocked(false); setD(j); } }, []);
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  const login = async () => { const r = await fetch("/api/login", { method: "POST", body: JSON.stringify({ pin, name }) }); if (r.ok) { setMsg(""); load(); } else setMsg("Wrong PIN or name missing"); };
  const save = async () => { setMsg(""); const r = await fetch("/api/data", { method: "POST", body: JSON.stringify(f) }); const j = await r.json(); if (!r.ok) { setMsg(j.error); return; } setF(blank()); setOpen(false); load(); };
  const [ob, setOb] = useState<any>(null); const [showSet, setShowSet] = useState(false);
  const saveOb = async () => { const r = await fetch("/api/data", { method: "PUT", body: JSON.stringify(ob) }); if (r.ok) { setShowSet(false); load(); } else setMsg((await r.json()).error); };
  const del = async (id: string) => { if (confirm("Delete this entry?")) { await fetch("/api/data?id=" + id, { method: "DELETE" }); load(); } };
  const set = (k: string, v: string) => setF(p => {
    const n: any = { ...p, [k]: v };
    if (k === "type") { n.ledger = v === "Transfer" ? "Transfer" : "Business"; n.category = v === "Income" ? INC[0] : v === "Expense" ? EXP[EXP.length - 1] : "Transfer"; }
    if (k === "ledger" && v === "Personal") { n.category = PERS[0]; n.account = "Owner Drawings (Hand)"; }
    if (k === "ledger" && v === "Business" && p.ledger === "Personal") { n.category = EXP[EXP.length - 1]; n.account = "Business Bank"; }
    return n; });
  if (locked) return <div className="wrap" style={{ maxWidth: 380, paddingTop: 80 }}><img src="/logo.jpeg" style={{ width: "100%" }} alt="Frame Theory" />
    <label>Your name</label><input value={name} onChange={e => setName(e.target.value)} /><label>Team PIN</label><input type="password" value={pin} onChange={e => setPin(e.target.value)} onKeyDown={e => e.key === "Enter" && login()} />
    <p className="err">{msg}</p><button onClick={login} style={{ width: "100%" }}>Unlock</button></div>;
  if (!d) return <div className="wrap">{msg ? <p className="err">{msg}</p> : "Loading…"}</div>;
  const txs: Tx[] = d.transactions.map((t: any) => ({ id: t.id, date: t.date, type: t.type, category: t.category, account: t.account, moneyIn: +t.money_in, moneyOut: +t.money_out, ledger: t.ledger, earnedRevenue: +t.earned_revenue, advanceApplied: +t.advance_applied }));
  const s = summarise(txs, { bank: +(d.settings?.opening_bank ?? 0), cash: +(d.settings?.opening_cash ?? 0), drawings: +(d.settings?.opening_drawings ?? 0) }, []);
  const cards: [string, number][] = [["Business Bank", s.bank], ["Business Cash", s.cash], ["Total business money", s.totalBusinessMoney], ["Cash received", s.cashReceived], ["Earned revenue", s.earnedRevenue], ["Unearned advances", s.unearnedAdvances],
    ["Business expenses", s.opExpenses], ["Earned profit", s.earnedProfit], ["Owner drawings in hand", s.drawingsBalance], ["Drawings taken", s.drawingsTaken]];
  const cats = f.ledger === "Personal" ? PERS : f.type === "Income" ? INC : EXP;
  return <div className="wrap"><div className="top"><img src="/logo.jpeg" alt="Frame Theory" /><div style={{ display: "flex", gap: 8 }}><button className="g" onClick={() => { setOb({ bank: (+(d.settings?.opening_bank ?? 0)) / 100, cash: (+(d.settings?.opening_cash ?? 0)) / 100, drawings: (+(d.settings?.opening_drawings ?? 0)) / 100 }); setShowSet(!showSet); }}>Settings</button><button onClick={() => setOpen(!open)}>{open ? "Close" : "+ Add Transaction"}</button></div></div>
    {showSet && ob && <div className="card"><b>Opening balances (₹) — balances on the day you start using this app</b><form className="f" onSubmit={e => { e.preventDefault(); saveOb(); }}>
      {(["bank", "cash", "drawings"] as const).map(k => <div key={k}><label>{k === "bank" ? "Business Bank" : k === "cash" ? "Business Cash" : "Owner Drawings (Hand)"}</label><input type="number" step="0.01" value={ob[k]} onChange={e => setOb({ ...ob, [k]: e.target.value })} /></div>)}
      <div style={{ alignSelf: "end" }}><button type="submit" style={{ width: "100%", marginTop: 12 }}>Save opening balances</button></div></form></div>}
    {msg && <p className="err">{msg}</p>}
    {open && <div className="card"><form className="f" onSubmit={e => { e.preventDefault(); save(); }}>
      <div><label>Date</label><input type="date" value={f.date} onChange={e => set("date", e.target.value)} /></div>
      <div><label>Type</label><select value={f.type} onChange={e => set("type", e.target.value)}><option>Income</option><option>Expense</option><option>Transfer</option></select></div>
      {f.type === "Expense" && <div><label>Ledger</label><select value={f.ledger} onChange={e => set("ledger", e.target.value)}><option>Business</option><option>Personal</option></select></div>}
      {f.type !== "Transfer" && <div><label>Category</label><select value={f.category} onChange={e => set("category", e.target.value)}>{cats.map(c => <option key={c}>{c}</option>)}</select></div>}
      <div><label>{f.type === "Transfer" ? "From account" : "Account"}</label><select value={f.account} onChange={e => set("account", e.target.value)}>{ACC.map(a => <option key={a}>{a}</option>)}</select></div>
      {f.type === "Transfer" && <div><label>To account</label><select value={f.toAccount} onChange={e => set("toAccount", e.target.value)}>{ACC.map(a => <option key={a}>{a}</option>)}</select></div>}
      <div><label>Amount (₹)</label><input type="number" step="0.01" min="0" value={f.amount} onChange={e => set("amount", e.target.value)} /></div>
      {f.type === "Income" && <><div><label>Earned revenue now (₹, optional)</label><input type="number" value={f.earned} onChange={e => set("earned", e.target.value)} /></div>
        <div><label>Advance applied (₹, optional)</label><input type="number" value={f.applied} onChange={e => set("applied", e.target.value)} /></div></>}
      <div><label>Description (client / employee / note)</label><input value={f.description} onChange={e => set("description", e.target.value)} /></div>
      <div style={{ alignSelf: "end" }}><button type="submit" style={{ width: "100%", marginTop: 12 }}>Save</button></div></form></div>}
    <h2>Money position</h2><div className="grid">{cards.map(([k, v]) => <div className="card" key={k}><small>{k}</small><b className={v < 0 ? "red" : ""}>{inr(v)}</b></div>)}</div>
    <h2>Recent transactions</h2><div className="card scroll"><table><thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Account</th><th>In</th><th>Out</th><th>Note</th><th>By</th><th></th></tr></thead><tbody>
      {d.transactions.slice(0, 100).map((t: any) => <tr key={t.id}><td>{t.date}</td><td>{t.type}</td><td>{t.category}</td><td>{t.account}</td><td>{+t.money_in ? inr(+t.money_in) : ""}</td><td>{+t.money_out ? inr(+t.money_out) : ""}</td><td>{t.description}</td><td>{t.created_by}</td><td><button className="g" onClick={() => del(t.id)}>✕</button></td></tr>)}
      {!d.transactions.length && <tr><td colSpan={9}>No transactions yet. Press “+ Add Transaction”.</td></tr>}</tbody></table></div></div>;
}
