"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Eye, Globe, Loader2, RefreshCw, ShieldAlert, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";

type CountryRequestItem = {
  id: string;
  license_id: string;
  license_key: string;
  pharmacy_name: string;
  current_country: "PK" | "GH";
  requested_country: "PK" | "GH";
  status: "pending" | "approved" | "rejected";
  reason?: string | null;
  app_version?: string | null;
  requested_by?: string | null;
  requested_at: string;
  approved_workspace_id?: string | null;
  decided_at?: string | null;
  decided_by?: string | null;
  rejection_reason?: string | null;
  compatibility_checks?: {
    has_posted_transactions?: boolean;
    isolated_workspace_required?: boolean;
    tax_engine_ready?: boolean;
    catalog_status?: string;
    app_version?: string | null;
  };
};

export default function CountryRequestsPage() {
  const [requests, setRequests] = useState<CountryRequestItem[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("all");
  const [selected, setSelected] = useState<CountryRequestItem | null>(null);
  const [decisionMode, setDecisionMode] = useState<"view" | "approve" | "reject">("view");
  const [notes, setNotes] = useState("");
  const [rejectionReason, setRejectionReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const qs = statusFilter === "all" ? "" : `?status=${statusFilter}`;
      const res = await fetch(`/api/admin/country-requests${qs}`);
      const data = await res.json();
      if (data?.ok) {
        setRequests(data.requests || []);
        setPendingCount(Number(data.pending_count || 0));
      } else {
        toast.error(data?.error || "Failed to load country requests");
      }
    } catch {
      toast.error("Network error loading country requests");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, [statusFilter]);

  async function submitDecision(action: "approve" | "reject") {
    if (!selected) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/country-requests/${selected.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          notes: notes.trim() || undefined,
          rejection_reason: action === "reject" ? rejectionReason.trim() || "Rejected by Super Admin" : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        toast.error(data?.error || "Action failed");
        return;
      }
      toast.success(
        action === "approve"
          ? `Approved ${selected.requested_country} activation (workspace ${data.workspace_id})`
          : "Request rejected; existing country remains unchanged."
      );
      setSelected(null);
      setNotes("");
      setRejectionReason("");
      await load();
    } catch {
      toast.error("Failed to save decision");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Globe className="h-6 w-6 text-orange-600" />
            Country Change Requests
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Super Admin approval gate for switching an existing license to Ghana (GH / GHS). Approved switches always provision an isolated workspace — existing Pakistan records are never converted.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {pendingCount > 0 && (
            <Badge className="bg-orange-600 text-white hover:bg-orange-600">
              {pendingCount} Pending
            </Badge>
          )}
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(["all", "pending", "approved", "rejected"] as const).map((s) => (
          <Button
            key={s}
            size="sm"
            variant={statusFilter === s ? "default" : "outline"}
            onClick={() => setStatusFilter(s)}
            className="capitalize"
          >
            {s}
          </Button>
        ))}
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Requests ({requests.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading requests...
            </div>
          ) : requests.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              No country change requests found.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-muted-foreground">
                  <th className="py-2.5 pr-4">Pharmacy</th>
                  <th className="py-2.5 pr-4">License</th>
                  <th className="py-2.5 pr-4">Country Change</th>
                  <th className="py-2.5 pr-4">Compatibility</th>
                  <th className="py-2.5 pr-4">Requested</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {requests.map((r) => (
                  <tr key={r.id} className="align-middle">
                    <td className="py-3 pr-4 font-medium">{r.pharmacy_name}</td>
                    <td className="py-3 pr-4 font-mono text-xs">{r.license_key}</td>
                    <td className="py-3 pr-4">
                      <Badge variant="outline">{r.current_country}</Badge>
                      <span className="mx-1.5 text-muted-foreground">→</span>
                      <Badge className="bg-orange-50 text-orange-700 border-orange-200 hover:bg-orange-50">
                        {r.requested_country}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-xs text-muted-foreground">
                      {r.compatibility_checks?.has_posted_transactions
                        ? "Isolated workspace required"
                        : "Clean setup"}
                      {" · "}
                      {r.compatibility_checks?.tax_engine_ready ? "Tax ready" : "Non-fiscal (GRA pending)"}
                    </td>
                    <td className="py-3 pr-4 text-xs text-muted-foreground">
                      {new Date(r.requested_at).toLocaleString()}
                    </td>
                    <td className="py-3 pr-4">
                      {r.status === "pending" && (
                        <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Pending</Badge>
                      )}
                      {r.status === "approved" && (
                        <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100">Approved</Badge>
                      )}
                      {r.status === "rejected" && (
                        <Badge variant="destructive">Rejected</Badge>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setSelected(r);
                            setDecisionMode("view");
                          }}
                        >
                          <Eye className="mr-1 h-3.5 w-3.5" /> Details
                        </Button>
                        {r.status === "pending" && (
                          <>
                            <Button
                              size="sm"
                              className="bg-orange-600 text-white hover:bg-orange-700"
                              onClick={() => {
                                setSelected(r);
                                setDecisionMode("approve");
                                setNotes("");
                              }}
                            >
                              <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                setSelected(r);
                                setDecisionMode("reject");
                                setRejectionReason("");
                                setNotes("");
                              }}
                            >
                              <XCircle className="mr-1 h-3.5 w-3.5" /> Reject
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {decisionMode === "approve"
                ? `Approve Switch to ${selected?.requested_country}`
                : decisionMode === "reject"
                  ? "Reject Country Change Request"
                  : "Country Change Request Details"}
            </DialogTitle>
            <DialogDescription>
              {selected?.pharmacy_name} · {selected?.license_key}
            </DialogDescription>
          </DialogHeader>

          {selected && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2 rounded-lg border bg-muted/40 p-3 text-xs">
                <div><strong>Current:</strong> {selected.current_country}</div>
                <div><strong>Requested:</strong> {selected.requested_country}</div>
                <div><strong>POS Version:</strong> {selected.app_version || "—"}</div>
                <div><strong>Requested By:</strong> {selected.requested_by || "POS Operator"}</div>
                <div><strong>Catalog:</strong> {selected.compatibility_checks?.catalog_status || "pending_import"}</div>
                <div><strong>Posted Txns:</strong> {selected.compatibility_checks?.has_posted_transactions ? "Yes" : "No"}</div>
                {selected.approved_workspace_id && (
                  <div className="col-span-2">
                    <strong>Approved Workspace:</strong> <span className="font-mono">{selected.approved_workspace_id}</span>
                  </div>
                )}
              </div>

              {selected.reason && (
                <div className="rounded-lg border p-3 text-xs">
                  <strong>Operator Reason:</strong> {selected.reason}
                </div>
              )}

              {selected.requested_country === "GH" && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Approving Ghana creates a separate isolated Ghana workspace (GH₵ / GHS / English). Existing Pakistan records stay untouched. GRA E-VAT tax compliance is NOT implemented yet (non-fiscal mode).
                  </span>
                </div>
              )}

              {decisionMode === "reject" && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Rejection Reason</label>
                  <Textarea
                    placeholder="Explain why the request was rejected..."
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                  />
                </div>
              )}

              {(decisionMode === "approve" || decisionMode === "reject") && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Admin Notes (optional)</label>
                  <Textarea
                    placeholder="Internal audit note"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelected(null)}>
              Close
            </Button>
            {decisionMode === "approve" && (
              <Button
                className="bg-orange-600 text-white hover:bg-orange-700"
                disabled={submitting}
                onClick={() => void submitDecision("approve")}
              >
                {submitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Confirm Approve
              </Button>
            )}
            {decisionMode === "reject" && (
              <Button
                variant="destructive"
                disabled={submitting}
                onClick={() => void submitDecision("reject")}
              >
                {submitting && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}
                Confirm Reject
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
