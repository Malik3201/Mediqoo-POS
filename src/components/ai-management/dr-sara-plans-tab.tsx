"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Coins,
  Crown,
  Gift,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface DrSaraPlanRow {
  code: string;
  name: string;
  description: string;
  monthly_price_pkr: number;
  is_free_trial: boolean;
  daily_voice_seconds: number;
  daily_vision_scans: number;
  daily_requests: number;
  day1_voice_seconds: number;
  day1_vision_scans: number;
  day1_requests: number;
  day2_voice_seconds: number;
  day2_vision_scans: number;
  day2_requests: number;
  day3_voice_seconds: number;
  day3_vision_scans: number;
  day3_requests: number;
  enabled: boolean;
  sort_order: number;
}

interface DrSaraAccessRow {
  license_id: string;
  client_id: string;
  client_name: string;
  client_phone: string;
  license_key: string;
  license_status: string;
  seats: number;
  enabled: boolean;
  plan_code: string;
  first_activated_at: string | null;
  billing_cycle_start: string | null;
  billing_cycle_end: string | null;
  bonus_voice_seconds: number;
  bonus_vision_scans: number;
  bonus_requests: number;
  notes: string;
  used_today: {
    voice_seconds: number;
    vision_scans: number;
    requests: number;
    sessions: number;
    estimated_cost_usd: number;
    estimated_cost_pkr: number;
  };
}

const fmtMin = (sec: number) => `${(sec / 60).toFixed(sec % 60 === 0 ? 0 : 1)}m`;

export function DrSaraPlansTab() {
  const [plans, setPlans] = useState<DrSaraPlanRow[]>([]);
  const [rows, setRows] = useState<DrSaraAccessRow[]>([]);
  const [dayKey, setDayKey] = useState("");
  const [costAssump, setCostAssump] = useState({ cost_per_voice_minute_usd: 0.035, cost_per_vision_scan_usd: 0.002, usd_to_pkr: 278 });
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Plan editor state
  const [editingPlan, setEditingPlan] = useState<Partial<DrSaraPlanRow> | null>(null);
  const [savingPlan, setSavingPlan] = useState(false);

  const loadAll = useCallback(async (q = "") => {
    setLoading(true);
    try {
      const [pRes, aRes] = await Promise.all([
        fetch("/api/admin/ai/dr-sara/plans", { cache: "no-store" }),
        fetch(`/api/admin/ai/dr-sara/access${q ? `?q=${encodeURIComponent(q)}` : ""}`, { cache: "no-store" }),
      ]);
      const pJson = await pRes.json();
      const aJson = await aRes.json();
      if (!pRes.ok) throw new Error(pJson?.error || "Failed to load plans");
      if (!aRes.ok) throw new Error(aJson?.error || "Failed to load access list");
      setPlans(pJson.data || []);
      if (pJson.cost_assumptions) setCostAssump(pJson.cost_assumptions);
      setRows(aJson.data || []);
      setDayKey(aJson.day_key || "");
    } catch (e: any) {
      toast.error(e?.message || "Failed to load Dr. Sara configuration");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const patchAccess = async (licenseId: string, body: Record<string, any>, successMsg: string) => {
    setBusyId(licenseId);
    try {
      const res = await fetch("/api/admin/ai/dr-sara/access", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ license_id: licenseId, ...body }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Update failed");
      toast.success(successMsg);
      await loadAll(search);
    } catch (e: any) {
      toast.error(e?.message || "Could not update license");
    } finally {
      setBusyId(null);
    }
  };

  const savePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlan?.code || !editingPlan?.name) {
      toast.error("Plan code and name are required.");
      return;
    }
    setSavingPlan(true);
    try {
      const res = await fetch("/api/admin/ai/dr-sara/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingPlan),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Could not save plan");
      toast.success(`Plan "${editingPlan.name}" saved.`);
      setEditingPlan(null);
      await loadAll(search);
    } catch (err: any) {
      toast.error(err?.message || "Save failed");
    } finally {
      setSavingPlan(false);
    }
  };

  const deletePlan = async (code: string) => {
    if (!window.confirm(`Delete plan "${code}"?`)) return;
    try {
      const res = await fetch(`/api/admin/ai/dr-sara/plans?code=${encodeURIComponent(code)}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Delete failed");
      toast.success("Plan deleted.");
      await loadAll(search);
    } catch (e: any) {
      toast.error(e?.message || "Delete failed");
    }
  };

  const enabledCount = rows.filter((r) => r.enabled).length;
  const totalCostPkrToday = rows.reduce((s, r) => s + r.used_today.estimated_cost_pkr, 0);
  const totalVoiceSecToday = rows.reduce((s, r) => s + r.used_today.voice_seconds, 0);
  const totalScansToday = rows.reduce((s, r) => s + r.used_today.vision_scans, 0);

  return (
    <div className="space-y-5">
      {/* KPI Overview */}
      <div className="grid gap-3 md:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Enabled Pharmacies</div>
            <div className="mt-1 text-2xl font-bold">
              {enabledCount} <span className="text-sm font-normal text-muted-foreground">/ {rows.length}</span>
            </div>
            <div className="text-[11px] text-muted-foreground">Button hidden for disabled licenses</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Voice Used Today</div>
            <div className="mt-1 text-2xl font-bold">{fmtMin(totalVoiceSecToday)}</div>
            <div className="text-[11px] text-muted-foreground">Day: {dayKey || "—"} (Asia/Karachi)</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Invoice Scans Today</div>
            <div className="mt-1 text-2xl font-bold">{totalScansToday}</div>
            <div className="text-[11px] text-muted-foreground">Gemini Flash Lite OCR</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs font-medium text-muted-foreground">Est. API Cost Today</div>
            <div className="mt-1 text-2xl font-bold">Rs {totalCostPkrToday.toLocaleString()}</div>
            <div className="text-[11px] text-muted-foreground">~${(totalCostPkrToday / costAssump.usd_to_pkr).toFixed(3)} USD</div>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Plans & Margin Calculator */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Crown className="h-5 w-5 text-orange-500" /> Dr. Sara Monthly Plans & Free Decay
            </CardTitle>
            <CardDescription>
              Set monthly PKR pricing & daily voice/scan quotas. Worst-case monthly API cost is calculated automatically so you always protect margin.
            </CardDescription>
          </div>
          <Button
            size="sm"
            onClick={() =>
              setEditingPlan({
                code: "",
                name: "",
                description: "",
                monthly_price_pkr: 2500,
                is_free_trial: false,
                daily_voice_seconds: 900,
                daily_vision_scans: 25,
                daily_requests: 80,
                enabled: true,
                sort_order: 5,
              })
            }
          >
            <Plus className="mr-1.5 h-3.5 w-3.5" /> New Plan
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {plans.map((p) => {
              const estWorstCostPkr = Math.round(
                ((p.daily_voice_seconds / 60) * costAssump.cost_per_voice_minute_usd +
                  p.daily_vision_scans * costAssump.cost_per_vision_scan_usd) *
                  30 *
                  costAssump.usd_to_pkr *
                  0.45 // realistic 45% avg daily utilization
              );
              return (
                <div key={p.code} className="flex flex-col justify-between rounded-xl border bg-card p-4 space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm">{p.name}</span>
                      <Badge variant={p.is_free_trial ? "secondary" : "default"}>
                        {p.is_free_trial ? "Free" : `Rs ${p.monthly_price_pkr.toLocaleString()}/mo`}
                      </Badge>
                    </div>
                    <p className="mt-1 text-[11px] text-muted-foreground">{p.description}</p>
                    <div className="mt-3 space-y-1 text-xs">
                      {p.is_free_trial ? (
                        <>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Day 1 (Heavy)</span>
                            <span className="font-mono font-semibold">{fmtMin(p.day1_voice_seconds)} · {p.day1_vision_scans} scans</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Day 2</span>
                            <span className="font-mono">{fmtMin(p.day2_voice_seconds)} · {p.day2_vision_scans} scans</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Day 3</span>
                            <span className="font-mono">{fmtMin(p.day3_voice_seconds)} · {p.day3_vision_scans} scans</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Day 4+</span>
                            <span className="font-mono">{fmtMin(p.daily_voice_seconds)} · {p.daily_vision_scans} scans</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Daily Voice</span>
                            <span className="font-mono font-semibold">{fmtMin(p.daily_voice_seconds)}/day</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Daily Scans</span>
                            <span className="font-mono font-semibold">{p.daily_vision_scans}/day</span>
                          </div>
                          <div className="flex justify-between border-t pt-1 mt-1 text-[11px]">
                            <span className="text-muted-foreground flex items-center gap-1"><Coins className="h-3 w-3" /> Est. Cost (~45% use)</span>
                            <span className={estWorstCostPkr > p.monthly_price_pkr ? "text-red-600 font-semibold" : "text-emerald-600 font-semibold"}>
                              ~Rs {estWorstCostPkr.toLocaleString()}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex gap-1.5 pt-1">
                    <Button variant="outline" size="sm" className="flex-1 h-7 text-xs" onClick={() => setEditingPlan(p)}>
                      Edit
                    </Button>
                    {p.code !== "free_trial" && (
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-red-600" onClick={() => void deletePlan(p.code)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {editingPlan && (
            <form onSubmit={savePlan} className="rounded-xl border border-orange-200 bg-orange-50/40 p-4 space-y-3 dark:bg-orange-950/20">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-orange-500" /> {editingPlan.code ? `Edit Plan: ${editingPlan.code}` : "Create Monthly Plan"}
                </h4>
                <Button type="button" variant="ghost" size="sm" onClick={() => setEditingPlan(null)}>Cancel</Button>
              </div>
              <div className="grid gap-3 md:grid-cols-4">
                <div>
                  <Label className="text-xs">Code</Label>
                  <Input
                    value={editingPlan.code || ""}
                    onChange={(e) => setEditingPlan({ ...editingPlan, code: e.target.value })}
                    placeholder="e.g. gold_monthly"
                    className="h-8 text-xs font-mono"
                  />
                </div>
                <div>
                  <Label className="text-xs">Display Name</Label>
                  <Input
                    value={editingPlan.name || ""}
                    onChange={(e) => setEditingPlan({ ...editingPlan, name: e.target.value })}
                    placeholder="Gold Monthly"
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Monthly Price (PKR)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editingPlan.monthly_price_pkr ?? 0}
                    onChange={(e) => setEditingPlan({ ...editingPlan, monthly_price_pkr: Number(e.target.value) })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Daily Voice (Seconds)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editingPlan.daily_voice_seconds ?? 600}
                    onChange={(e) => setEditingPlan({ ...editingPlan, daily_voice_seconds: Number(e.target.value) })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Daily Vision Scans</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editingPlan.daily_vision_scans ?? 15}
                    onChange={(e) => setEditingPlan({ ...editingPlan, daily_vision_scans: Number(e.target.value) })}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs">Daily Requests</Label>
                  <Input
                    type="number"
                    min={0}
                    value={editingPlan.daily_requests ?? 60}
                    onChange={(e) => setEditingPlan({ ...editingPlan, daily_requests: Number(e.target.value) })}
                    className="h-8 text-xs"
                  />
                </div>
                <div className="md:col-span-2">
                  <Label className="text-xs">Description</Label>
                  <Input
                    value={editingPlan.description || ""}
                    onChange={(e) => setEditingPlan({ ...editingPlan, description: e.target.value })}
                    className="h-8 text-xs"
                  />
                </div>
              </div>
              {editingPlan.is_free_trial && (
                <div className="grid gap-2 md:grid-cols-6 border-t pt-3">
                  <div>
                    <Label className="text-[11px]">Day 1 Voice (s)</Label>
                    <Input type="number" className="h-8 text-xs" value={editingPlan.day1_voice_seconds ?? 900} onChange={(e) => setEditingPlan({ ...editingPlan, day1_voice_seconds: Number(e.target.value) })} />
                  </div>
                  <div>
                    <Label className="text-[11px]">Day 1 Scans</Label>
                    <Input type="number" className="h-8 text-xs" value={editingPlan.day1_vision_scans ?? 25} onChange={(e) => setEditingPlan({ ...editingPlan, day1_vision_scans: Number(e.target.value) })} />
                  </div>
                  <div>
                    <Label className="text-[11px]">Day 2 Voice (s)</Label>
                    <Input type="number" className="h-8 text-xs" value={editingPlan.day2_voice_seconds ?? 420} onChange={(e) => setEditingPlan({ ...editingPlan, day2_voice_seconds: Number(e.target.value) })} />
                  </div>
                  <div>
                    <Label className="text-[11px]">Day 2 Scans</Label>
                    <Input type="number" className="h-8 text-xs" value={editingPlan.day2_vision_scans ?? 12} onChange={(e) => setEditingPlan({ ...editingPlan, day2_vision_scans: Number(e.target.value) })} />
                  </div>
                  <div>
                    <Label className="text-[11px]">Day 3 Voice (s)</Label>
                    <Input type="number" className="h-8 text-xs" value={editingPlan.day3_voice_seconds ?? 240} onChange={(e) => setEditingPlan({ ...editingPlan, day3_voice_seconds: Number(e.target.value) })} />
                  </div>
                  <div>
                    <Label className="text-[11px]">Day 3 Scans</Label>
                    <Input type="number" className="h-8 text-xs" value={editingPlan.day3_vision_scans ?? 6} onChange={(e) => setEditingPlan({ ...editingPlan, day3_vision_scans: Number(e.target.value) })} />
                  </div>
                </div>
              )}
              <Button type="submit" size="sm" disabled={savingPlan}>
                {savingPlan ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />}
                Save Plan
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Per-Pharmacy Access & Plan Assignment */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="text-lg">Pharmacy Access & Assigned Plans</CardTitle>
            <CardDescription>
              Toggle Dr. Sara button visibility per license. Disabled pharmacies NEVER see the button and incur zero API cost.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") void loadAll(search); }}
                placeholder="Search pharmacy or key..."
                className="h-8 w-56 pl-8 text-xs"
              />
            </div>
            <Button variant="outline" size="sm" onClick={() => void loadAll(search)}>
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading licenses...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Pharmacy / License</th>
                    <th className="py-2 px-2 font-medium">Dr. Sara Button</th>
                    <th className="py-2 px-2 font-medium">Assigned Plan</th>
                    <th className="py-2 px-2 font-medium">Cycle End</th>
                    <th className="py-2 px-2 font-medium">Used Today</th>
                    <th className="py-2 px-2 font-medium">Est. Cost</th>
                    <th className="py-2 pl-2 font-medium text-right">Quick Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.map((r) => {
                    const busy = busyId === r.license_id;
                    return (
                      <tr key={r.license_id} className="hover:bg-muted/30">
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold text-sm">{r.client_name}</div>
                          <div className="font-mono text-[10.5px] text-muted-foreground">{r.license_key}</div>
                        </td>
                        <td className="py-2.5 px-2">
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={r.enabled}
                              disabled={busy}
                              onCheckedChange={(v) =>
                                void patchAccess(
                                  r.license_id,
                                  { enabled: v },
                                  v ? `Dr. Sara enabled for ${r.client_name}` : `Dr. Sara hidden for ${r.client_name}`
                                )
                              }
                            />
                            <span className={r.enabled ? "font-semibold text-emerald-600" : "text-muted-foreground"}>
                              {r.enabled ? "Visible" : "Hidden"}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2">
                          <select
                            className="h-8 rounded-md border bg-background px-2 text-xs"
                            value={r.plan_code}
                            disabled={busy}
                            onChange={(e) =>
                              void patchAccess(
                                r.license_id,
                                { plan_code: e.target.value, enabled: true },
                                `Assigned ${e.target.value} to ${r.client_name}`
                              )
                            }
                          >
                            {plans.map((p) => (
                              <option key={p.code} value={p.code}>
                                {p.name} {p.monthly_price_pkr > 0 ? `(Rs ${p.monthly_price_pkr})` : "(Free)"}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-2.5 px-2 text-muted-foreground">
                          {r.billing_cycle_end ? new Date(r.billing_cycle_end).toLocaleDateString("en-GB") : "Free Tier"}
                        </td>
                        <td className="py-2.5 px-2 font-mono">
                          {fmtMin(r.used_today.voice_seconds)} · {r.used_today.vision_scans} scans
                        </td>
                        <td className="py-2.5 px-2 font-mono">
                          Rs {r.used_today.estimated_cost_pkr}
                        </td>
                        <td className="py-2.5 pl-2 text-right space-x-1">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 px-2 text-[11px]"
                            disabled={busy}
                            title="Grant +10 min voice & +15 scans bonus"
                            onClick={() =>
                              void patchAccess(
                                r.license_id,
                                {
                                  bonus_voice_seconds: r.bonus_voice_seconds + 600,
                                  bonus_vision_scans: r.bonus_vision_scans + 15,
                                },
                                `Added +10m voice & +15 scans bonus to ${r.client_name}`
                              )
                            }
                          >
                            <Gift className="mr-1 h-3 w-3" /> +10m Bonus
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-muted-foreground">
                        No matching active licenses found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
