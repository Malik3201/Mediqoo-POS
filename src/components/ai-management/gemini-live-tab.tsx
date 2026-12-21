"use client";

import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Mic, RefreshCw, ShieldCheck, Trash2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

interface GeminiLiveStatus {
  configured: boolean;
  source: "database" | "env" | "none";
  id: string | null;
  masked_key: string | null;
  model: string;
  enabled: boolean;
  status: string;
  last_success_at: string | null;
  last_failure_at: string | null;
  last_failure_reason: string | null;
  updated_at: string | null;
  updated_by: string | null;
  env_fallback_present: boolean;
  env_masked_key: string | null;
}

const SUGGESTED_MODELS = [
  "models/gemini-2.5-flash-native-audio-preview-12-2025",
  "models/gemini-2.5-flash-preview-native-audio-dialog",
  "models/gemini-2.0-flash-live-001",
];

export function GeminiLiveTab() {
  const [data, setData] = useState<GeminiLiveStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [apiKey, setApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [model, setModel] = useState(SUGGESTED_MODELS[0]);
  const [enabled, setEnabled] = useState(true);
  const [lastTest, setLastTest] = useState<{ ok: boolean; latencyMs: number; version?: string; error?: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/ai/gemini-live", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to load");
      setData(json.data);
      setModel(json.data?.model || SUGGESTED_MODELS[0]);
      setEnabled(Boolean(json.data?.enabled ?? true));
    } catch (e: any) {
      toast.error(e?.message || "Could not load Gemini Live settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKey.trim() && data?.source !== "database") {
      toast.error("Please paste your Gemini API key first.");
      return;
    }
    setSaving(true);
    setLastTest(null);
    try {
      const res = await fetch("/api/admin/ai/gemini-live", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          api_key: apiKey.trim() || undefined,
          model: model.trim(),
          enabled,
          verify_now: true,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to save key");
      setData(json.data);
      setApiKey("");
      setLastTest(json.test || null);
      if (json.test?.ok) {
        toast.success(`Gemini Live key saved & verified (${json.test.latencyMs}ms)!`);
      } else if (json.test && !json.test.ok) {
        toast.warning(`Key saved, but test returned: ${json.test.error}`);
      } else {
        toast.success("Gemini Live settings saved.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setLastTest(null);
    try {
      const res = await fetch("/api/admin/ai/gemini-live", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Test failed");
      setData(json.data);
      setLastTest(json.test || null);
      if (json.test?.ok) {
        toast.success(`Live token test passed (${json.test.latencyMs}ms · ${json.test.version})`);
      } else {
        toast.error(`Key test failed: ${json.test?.error || "Invalid key"}`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Test failed");
    } finally {
      setTesting(false);
    }
  };

  const handleToggleEnabled = async (next: boolean) => {
    if (data?.source !== "database") {
      setEnabled(next);
      return;
    }
    try {
      const res = await fetch("/api/admin/ai/gemini-live", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Toggle failed");
      setData(json.data);
      setEnabled(next);
      toast.success(next ? "Gemini Live Voice enabled" : "Gemini Live Voice disabled (POS falls back automatically)");
    } catch (err: any) {
      toast.error(err?.message || "Could not update toggle");
    }
  };

  const handleDelete = async () => {
    if (!window.confirm("Delete the saved Gemini Live API key from the database?")) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/ai/gemini-live", { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Delete failed");
      setData(json.data);
      setLastTest(null);
      setApiKey("");
      toast.success(
        json.data?.env_fallback_present
          ? "DB key deleted (now falling back to Vercel env key)."
          : "Gemini Live API key deleted."
      );
    } catch (err: any) {
      toast.error(err?.message || "Delete failed");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="flex items-center gap-2 py-12 justify-center text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading Gemini Live Voice configuration...
        </CardContent>
      </Card>
    );
  }

  const badgeVariant = !data?.configured
    ? "secondary"
    : data.status === "Healthy"
    ? "default"
    : "destructive";

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="grid h-9 w-9 place-items-center rounded-lg bg-orange-500/10 text-orange-600">
                <Mic className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-lg">Gemini Live Voice (Dr. Sara / Aiva)</CardTitle>
                <CardDescription>
                  Manage the Google Gemini Live API key directly here — encrypted with AES-256-GCM. Changes apply instantly with zero Vercel redeploy.
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={badgeVariant}>
                {data?.source === "database" && !data.enabled
                  ? "Disabled (DB)"
                  : data?.source === "database"
                  ? `Active · DB (${data.status})`
                  : data?.source === "env"
                  ? "Active · Vercel ENV"
                  : "Not Configured"}
              </Badge>
              <Button variant="outline" size="sm" onClick={() => void load()}>
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Refresh
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Current Status Summary */}
          <div className="grid gap-3 rounded-lg border bg-muted/30 p-4 md:grid-cols-3">
            <div>
              <div className="text-xs font-medium text-muted-foreground">Active Key</div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-sm font-semibold">
                <KeyRound className="h-3.5 w-3.5 text-muted-foreground" />
                {data?.masked_key || "None saved"}
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                Source: {data?.source === "database" ? "Encrypted Database (editable)" : data?.source === "env" ? "Vercel Environment Variable" : "—"}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-muted-foreground">Live Audio Model</div>
              <div className="mt-1 truncate font-mono text-xs font-semibold" title={data?.model}>
                {data?.model || SUGGESTED_MODELS[0]}
              </div>
              {data?.updated_by && (
                <div className="mt-0.5 text-[11px] text-muted-foreground">Updated by {data.updated_by}</div>
              )}
            </div>
            <div className="flex items-center justify-between md:justify-end gap-3">
              <div className="text-right">
                <div className="text-xs font-medium">Enable Live Voice</div>
                <div className="text-[11px] text-muted-foreground">Turn off to use fallback</div>
              </div>
              <Switch checked={enabled} onCheckedChange={(v) => void handleToggleEnabled(v)} />
            </div>
          </div>

          {data?.env_fallback_present && data.source === "database" && (
            <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-blue-900 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                The database key ({data.masked_key}) currently overrides your Vercel env key ({data.env_masked_key}). If you delete the DB key, it will fall back to the Vercel env key.
              </span>
            </div>
          )}

          {lastTest && (
            <div
              className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
                lastTest.ok
                  ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"
                  : "border-red-300 bg-red-50 text-red-900 dark:bg-red-950/30 dark:text-red-200"
              }`}
            >
              {lastTest.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />}
              <span>
                {lastTest.ok
                  ? `Verified with Google Gemini Live (${lastTest.version || "v1beta"}) in ${lastTest.latencyMs}ms — ephemeral token issued successfully.`
                  : `Verification failed (${lastTest.latencyMs}ms): ${lastTest.error}`}
              </span>
            </div>
          )}

          {data?.last_failure_reason && !lastTest && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>Last failure: {data.last_failure_reason}</span>
            </div>
          )}

          {/* Add / Edit Form */}
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="gemini-live-key">
                {data?.source === "database" ? "Replace Gemini API Key (leave empty to keep current key)" : "Gemini API Key (Google AI Studio)"}
              </Label>
              <div className="relative flex gap-2">
                <Input
                  id="gemini-live-key"
                  type={showKey ? "text" : "password"}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={data?.source === "database" ? "Paste new AIza... key to replace" : "AIzaSy..."}
                  className="font-mono pr-10"
                  autoComplete="off"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setShowKey((v) => !v)}
                  title={showKey ? "Hide key" : "Show key"}
                >
                  {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Stored encrypted on MongoDB. POS terminals only ever receive short-lived 15-minute ephemeral session tokens — never the real API key.
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="gemini-live-model">Live Audio Model</Label>
              <Input
                id="gemini-live-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                list="gemini-live-models-list"
                className="font-mono text-xs"
              />
              <datalist id="gemini-live-models-list">
                {SUGGESTED_MODELS.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                  {data?.source === "database" ? "Save & Verify Key" : "Save Gemini Key"}
                </Button>
                <Button type="button" variant="outline" disabled={testing || (!data?.configured && !data?.env_fallback_present)} onClick={() => void handleTest()}>
                  {testing ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-1.5 h-4 w-4" />}
                  Test Key Live
                </Button>
              </div>

              {data?.source === "database" && (
                <Button type="button" variant="destructive" size="sm" disabled={deleting} onClick={() => void handleDelete()}>
                  {deleting ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Trash2 className="mr-1.5 h-4 w-4" />}
                  Delete Key
                </Button>
              )}
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
