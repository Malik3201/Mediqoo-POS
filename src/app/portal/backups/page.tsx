"use client";

import { useEffect, useState } from "react";
import { format } from "date-fns";
import {
  Download,
  Cloud,
  AlertCircle,
  ShieldCheck,
  Clock,
  HardDrive,
  CheckCircle2,
  Database,
} from "lucide-react";
import { toast } from "sonner";
import { formatBytes } from "@/lib/utils";
import {
  PortalPageHeader,
  PortalRefreshButton,
  PortalSectionCard,
  PortalStatusBadge,
  PortalEmptyState,
  PortalActionButton,
  PortalConfirmModal,
} from "@/components/portal/PortalUI";
import { fetchPortalCached, getPortalCached } from "@/lib/portal-cache";

interface Backup {
  id: string;
  license_id: string;
  _project_name: string;
  backup_type: string;
  created_at: string;
  uploaded_at: string;
  size_bytes: number;
  app_version: string;
  status: string;
  verification_status?: "pending" | "verified" | "quarantined" | "rejected";
  retention_tier?: "recent" | "daily" | "weekly" | "pinned" | "quarantined";
  anomaly_reason?: string | null;
}

export default function PortalBackupsPage() {
  const [backups, setBackups] = useState<Backup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [pendingDownload, setPendingDownload] = useState<{ id: string; label: string } | null>(null);

  const fetchBackups = async (forceRefresh = false) => {
    const url = "/api/portal/backups";
    const cached = getPortalCached<any>(url, 45_000);
    if (cached) {
      setBackups(cached.data.backups || []);
      setLoading(false);
      if (!forceRefresh && cached.isFresh) return;
    } else {
      setLoading(true);
    }

    setError("");
    try {
      const { data } = await fetchPortalCached<any>(url, {
        ttlMs: 45_000,
        forceRefresh,
      });
      setBackups(data.backups || []);
    } catch (err: any) {
      if (!cached) setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchBackups(false);
  }, []);

  const downloadBackup = async (id: string, label: string) => {
    setDownloadingId(id);
    const toastId = toast.loading(`Preparing ${label} download...`);
    try {
      const res = await fetch(`/api/portal/backups/${id}/download`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Download failed");

      toast.success("Download starting", { id: toastId });

      const link = document.createElement("a");
      link.href = data.download_url;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setPendingDownload(null);
    } catch (err: any) {
      toast.error(err.message, { id: toastId });
    } finally {
      setDownloadingId(null);
    }
  };

  const verifiedBackups = backups.filter((b) => b.verification_status !== "quarantined" && b.verification_status !== "rejected");
  const quarantinedBackups = backups.filter((b) => b.verification_status === "quarantined");
  const latestBackup = verifiedBackups[0] || null;
  const previousBackup = verifiedBackups[1] || null;
  const olderRecoveryPoints = verifiedBackups.slice(2);
  const hasBackups = verifiedBackups.length > 0;

  return (
    <div className="space-y-4 sm:space-y-5 max-w-5xl animate-portal-in">
      <PortalPageHeader
        icon={<Cloud className="w-5 h-5" />}
        title="Cloud Backups"
        subtitle="Continuous encrypted disaster recovery snapshots for your pharmacy. Download anytime."
        badge={
          <PortalStatusBadge tone={hasBackups ? "emerald" : "amber"} dot>
            {hasBackups ? "Protected" : "Never Backed Up"}
          </PortalStatusBadge>
        }
        actions={<PortalRefreshButton loading={loading} onClick={() => void fetchBackups(true)} />}
      />

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm font-semibold text-rose-800 flex items-center gap-2.5">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Quarantined Backup Alert (Section 32: Never present damaged backups as normal healthy backups) */}
      {quarantinedBackups.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs sm:text-sm text-amber-900 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              {quarantinedBackups.length} Backup{quarantinedBackups.length === 1 ? "" : "s"} Flagged — Needs Review
            </p>
            <p className="text-xs leading-relaxed text-amber-800">
              {quarantinedBackups[0].anomaly_reason ||
                "An unexpected reduction in stored records was detected. Your earlier verified healthy backups have been automatically protected and were not deleted."}
            </p>
          </div>
        </div>
      )}

      {/* Tiered Retention Policy Banner */}
      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[#009A4D] flex items-center justify-center shrink-0">
            <HardDrive className="h-4 w-4" />
          </div>
          <div className="text-xs text-slate-600 leading-relaxed">
            <strong className="text-slate-900 block sm:inline">Tiered Disaster Recovery Retention: </strong>
            Up to 5 recent, 7 daily, and 4 weekly verified recovery points are protected automatically. Suspicious snapshots cannot overwrite healthy backups.
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <span className="text-xs font-extrabold text-slate-900 tabular-nums bg-emerald-50 border border-emerald-200 rounded-full px-3 py-1">
            {verifiedBackups.length} Verified Recovery {verifiedBackups.length === 1 ? "Point" : "Points"}
          </span>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-72 rounded-2xl bg-slate-100 animate-pulse" />
          <div className="h-72 rounded-2xl bg-slate-100 animate-pulse" />
        </div>
      ) : !hasBackups ? (
        <PortalSectionCard>
          <PortalEmptyState
            icon={<Cloud className="w-7 h-7" />}
            title="No Cloud Backup Available Yet"
            description="Your AivraSol POS terminal automatically uploads encrypted backups continuously as sales and stock updates occur."
          />
        </PortalSectionCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 1. Latest Backup */}
          <PortalSectionCard className="overflow-hidden flex flex-col border-slate-300 border-t-[3px] border-t-emerald-600 shadow-sm">
            <div className="px-5 py-4 bg-[#0F172B] border-b border-slate-800 text-white flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-lg bg-slate-800 border border-slate-700 text-emerald-400 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-white">Latest Backup</h3>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Authoritative most recent recovery snapshot
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[10px] font-extrabold uppercase tracking-wider shrink-0">
                LATEST
              </span>
            </div>

            <div className="p-5 space-y-3 flex-1 text-xs">
              <div className="flex justify-between items-center py-2 border-b border-slate-100">
                <span className="text-slate-500 flex items-center gap-1.5 font-medium">
                  <Clock className="h-3.5 w-3.5 text-slate-400" /> Snapshot Time
                </span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {latestBackup.uploaded_at
                    ? format(new Date(latestBackup.uploaded_at), "dd/MM/yyyy hh:mm a")
                    : format(new Date(latestBackup.created_at), "dd/MM/yyyy hh:mm a")}
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-slate-100">
                <span className="text-slate-500 flex items-center gap-1.5 font-medium">
                  <Database className="h-3.5 w-3.5 text-slate-400" /> Archive Size
                </span>
                <span className="font-mono font-bold text-slate-900">
                  {latestBackup.size_bytes ? formatBytes(latestBackup.size_bytes) : "—"}
                </span>
              </div>
              <div className="flex justify-between items-center py-2 border-b border-slate-100">
                <span className="text-slate-500 font-medium">POS Terminal Version</span>
                <span className="font-mono text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                  {latestBackup.app_version || "1.5.x"}
                </span>
              </div>
              <div className="flex justify-between items-center py-1.5">
                <span className="text-slate-500 font-medium">Security Integrity</span>
                <PortalStatusBadge tone="emerald">
                  <ShieldCheck className="w-3 h-3" />
                  Verified &amp; Encrypted
                </PortalStatusBadge>
              </div>
            </div>

            <div className="p-4 pt-0">
              <PortalActionButton
                variant="primary"
                size="lg"
                fullWidth
                loading={downloadingId === latestBackup.id}
                loadingText="Preparing Download…"
                icon={<Download className="h-4 w-4" />}
                onClick={() =>
                  setPendingDownload({ id: latestBackup.id, label: "Latest Encrypted Backup" })
                }
              >
                Download Latest Backup
              </PortalActionButton>
            </div>
          </PortalSectionCard>

          {/* 2. Previous Backup */}
          {previousBackup ? (
            <PortalSectionCard className="overflow-hidden flex flex-col">
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200/80 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900">
                    Previous Backup
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Prior verified recovery snapshot fallback
                  </p>
                </div>
              </div>

              <div className="p-5 space-y-3 flex-1 text-xs">
                <div className="flex justify-between items-center py-2 border-b border-slate-100">
                  <span className="text-slate-500 flex items-center gap-1.5 font-medium">
                    <Clock className="h-3.5 w-3.5 text-slate-400" /> Snapshot Time
                  </span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {previousBackup.uploaded_at
                      ? format(new Date(previousBackup.uploaded_at), "dd/MM/yyyy hh:mm a")
                      : format(new Date(previousBackup.created_at), "dd/MM/yyyy hh:mm a")}
                  </span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-slate-100">
                  <span className="text-slate-500 flex items-center gap-1.5 font-medium">
                    <Database className="h-3.5 w-3.5 text-slate-400" /> Archive Size
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {previousBackup.size_bytes ? formatBytes(previousBackup.size_bytes) : "—"}
                  </span>
                </div>
                <div className="flex justify-between items-center py-2 border-b border-slate-100">
                  <span className="text-slate-500 font-medium">POS Terminal Version</span>
                  <span className="font-mono text-[11px] font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md">
                    {previousBackup.app_version || "1.5.x"}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1.5">
                  <span className="text-slate-500 font-medium">Security Integrity</span>
                  <PortalStatusBadge tone="emerald">
                    <ShieldCheck className="w-3 h-3" />
                    Verified &amp; Encrypted
                  </PortalStatusBadge>
                </div>
              </div>

              <div className="p-4 pt-0">
                <PortalActionButton
                  variant="secondary"
                  size="lg"
                  fullWidth
                  loading={downloadingId === previousBackup.id}
                  loadingText="Preparing Download…"
                  icon={<Download className="h-4 w-4" />}
                  onClick={() =>
                    setPendingDownload({
                      id: previousBackup.id,
                      label: "Previous Encrypted Backup",
                    })
                  }
                >
                  Download Previous Backup
                </PortalActionButton>
              </div>
            </PortalSectionCard>
          ) : (
            <PortalSectionCard className="border-dashed flex flex-col justify-center items-center p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mb-3">
                <Clock className="h-6 w-6" />
              </div>
              <h4 className="font-bold text-sm text-slate-800">No Previous Backup Yet</h4>
              <p className="text-xs text-slate-500 mt-1 max-w-xs leading-relaxed">
                A secondary fallback snapshot will appear here automatically after the next POS cloud backup cycle.
              </p>
            </PortalSectionCard>
          )}
        </div>
      )}

      {!loading && olderRecoveryPoints.length > 0 && (
        <PortalSectionCard className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200/80 bg-slate-50 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Additional Verified Recovery Points</h3>
              <p className="text-xs text-slate-500">Recent, daily, and weekly historical snapshots retained for disaster recovery</p>
            </div>
            <span className="text-xs font-bold text-slate-600">{olderRecoveryPoints.length} points</span>
          </div>
          <div className="divide-y divide-slate-100">
            {olderRecoveryPoints.map((b) => (
              <div key={b.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                  <div>
                    <p className="font-bold text-slate-900 tabular-nums">
                      {b.uploaded_at
                        ? format(new Date(b.uploaded_at), "dd/MM/yyyy hh:mm a")
                        : format(new Date(b.created_at), "dd/MM/yyyy hh:mm a")}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {b._project_name} · {b.size_bytes ? formatBytes(b.size_bytes) : "—"} · v{b.app_version || "1.7.x"}
                      {b.retention_tier ? ` · ${b.retention_tier}` : ""}
                    </p>
                  </div>
                </div>
                <PortalActionButton
                  variant="secondary"
                  size="sm"
                  loading={downloadingId === b.id}
                  icon={<Download className="h-3.5 w-3.5" />}
                  onClick={() =>
                    setPendingDownload({
                      id: b.id,
                      label: `Verified Backup (${format(new Date(b.uploaded_at || b.created_at), "dd/MM/yyyy hh:mm a")})`,
                    })
                  }
                >
                  Download
                </PortalActionButton>
              </div>
            ))}
          </div>
        </PortalSectionCard>
      )}

      <PortalConfirmModal
        open={Boolean(pendingDownload)}
        onClose={() => setPendingDownload(null)}
        onConfirm={async () => {
          if (!pendingDownload) return;
          await downloadBackup(pendingDownload.id, pendingDownload.label);
        }}
        loading={Boolean(pendingDownload && downloadingId === pendingDownload.id)}
        tone="primary"
        title="Download Encrypted Pharmacy Backup?"
        description="This downloads a full encrypted recovery archive containing your pharmacy's POS data. Keep the downloaded file stored securely."
        details={pendingDownload?.label}
        confirmLabel="Download Archive"
      />
    </div>
  );
}
