import crypto from "node:crypto";
import mongoose, { Schema, Document } from "mongoose";

export type IncidentSeverity = "critical" | "error" | "warning";
export type IncidentCategory =
  | "react_crash"
  | "unhandled_error"
  | "electron_fatal"
  | "checkout_slow"
  | "checkout_error"
  | "print_error"
  | "sync_error"
  | "backup_error"
  | "storage_lock"
  | "fbr_error"
  | "data_integrity";
export type IncidentStatus = "open" | "acknowledged" | "resolved" | "ignored";

export interface IncidentAiDiagnosis {
  analyzed_at: Date;
  source: "ai" | "rules";
  model: string | null;
  summary: string;
  root_cause: string;
  fix_mode: "system_action" | "development_fix" | "manual_check";
  fix_label: string;
  steps: string[];
  suspected_area: string | null;
  safe_action: "pull_logs" | "resolve" | "none";
}

export interface IncidentAlertEmailState {
  sent: boolean;
  sent_at: Date | null;
  recipient: string | null;
  error: string | null;
  last_attempt_at: Date | null;
  alert_count: number;
}

export interface IncidentBreadcrumb {
  ts: string;
  type: string;
  message: string;
}

export interface ITelemetryIncident extends Document {
  id: string;
  dedup_key: string;
  client_id: string | null;
  client_name: string | null;
  project_id: string | null;
  pharmacy_name: string | null;
  license_id: string;
  license_key: string;
  seat_id: string | null;
  machine_id: string;
  terminal_number: number | null;
  role: "main" | "client";
  hostname: string | null;
  platform: string;
  app_version: string;
  severity: IncidentSeverity;
  category: IncidentCategory;
  route: string | null;
  error_name: string;
  error_message: string;
  fingerprint: string;
  stack_trace: string | null;
  component_stack: string | null;
  breadcrumbs: IncidentBreadcrumb[];
  exact_log_tail: string[];
  metadata: Record<string, any>;
  risk_code?: string | null;
  ai_diagnosis?: IncidentAiDiagnosis | null;
  alert_email?: IncidentAlertEmailState | null;
  occurrence_count: number;
  first_seen_at: Date;
  last_seen_at: Date;
  status: IncidentStatus;
  resolved_by: string | null;
  resolved_at: Date | null;
  resolution_note: string | null;
  created_at: Date;
  updated_at: Date;
}

const BreadcrumbSchema = new Schema<IncidentBreadcrumb>(
  {
    ts: { type: String, required: true },
    type: { type: String, required: true },
    message: { type: String, required: true },
  },
  { _id: false }
);

const TelemetryIncidentSchema = new Schema<ITelemetryIncident>(
  {
    id: {
      type: String,
      default: () => crypto.randomUUID(),
      unique: true,
      index: true,
    },
    dedup_key: { type: String, required: true, unique: true, index: true },
    client_id: { type: String, default: null, index: true },
    client_name: { type: String, default: null },
    project_id: { type: String, default: null },
    pharmacy_name: { type: String, default: null },
    license_id: { type: String, required: true, index: true },
    license_key: { type: String, required: true },
    seat_id: { type: String, default: null },
    machine_id: { type: String, required: true, index: true },
    terminal_number: { type: Number, default: null },
    role: { type: String, enum: ["main", "client"], default: "main" },
    hostname: { type: String, default: null },
    platform: { type: String, default: "desktop" },
    app_version: { type: String, default: "unknown", index: true },
    severity: {
      type: String,
      enum: ["critical", "error", "warning"],
      default: "error",
      index: true,
    },
    category: {
      type: String,
      enum: [
        "react_crash",
        "unhandled_error",
        "electron_fatal",
        "checkout_slow",
        "checkout_error",
        "print_error",
        "sync_error",
        "backup_error",
        "storage_lock",
        "fbr_error",
        "data_integrity",
      ],
      default: "unhandled_error",
      index: true,
    },
    route: { type: String, default: null },
    error_name: { type: String, default: "Error" },
    error_message: { type: String, required: true },
    fingerprint: { type: String, required: true, index: true },
    stack_trace: { type: String, default: null },
    component_stack: { type: String, default: null },
    breadcrumbs: { type: [BreadcrumbSchema], default: [] },
    exact_log_tail: { type: [String], default: [] },
    metadata: { type: Schema.Types.Mixed, default: {} },
    risk_code: { type: String, default: null, index: true },
    ai_diagnosis: {
      type: new Schema(
        {
          analyzed_at: { type: Date, default: () => new Date() },
          source: { type: String, enum: ["ai", "rules"], default: "rules" },
          model: { type: String, default: null },
          summary: { type: String, default: "" },
          root_cause: { type: String, default: "" },
          fix_mode: {
            type: String,
            enum: ["system_action", "development_fix", "manual_check"],
            default: "manual_check",
          },
          fix_label: { type: String, default: "Review Logs" },
          steps: { type: [String], default: [] },
          suspected_area: { type: String, default: null },
          safe_action: {
            type: String,
            enum: ["pull_logs", "resolve", "none"],
            default: "pull_logs",
          },
        },
        { _id: false }
      ),
      default: null,
    },
    alert_email: {
      type: new Schema(
        {
          sent: { type: Boolean, default: false },
          sent_at: { type: Date, default: null },
          recipient: { type: String, default: null },
          error: { type: String, default: null },
          last_attempt_at: { type: Date, default: null },
          alert_count: { type: Number, default: 0 },
        },
        { _id: false }
      ),
      default: null,
    },
    occurrence_count: { type: Number, default: 1 },
    first_seen_at: { type: Date, default: () => new Date() },
    last_seen_at: { type: Date, default: () => new Date() },
    status: {
      type: String,
      enum: ["open", "acknowledged", "resolved", "ignored"],
      default: "open",
      index: true,
    },
    resolved_by: { type: String, default: null },
    resolved_at: { type: Date, default: null },
    resolution_note: { type: String, default: null },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        delete (ret as any)._id;
        delete (ret as any).__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

TelemetryIncidentSchema.index({ status: 1, severity: 1, last_seen_at: -1 });
TelemetryIncidentSchema.index({ license_id: 1, machine_id: 1, last_seen_at: -1 });
// Automatic 90-day retention to prevent database bloat at 500+ pharmacies
TelemetryIncidentSchema.index(
  { last_seen_at: 1 },
  { expireAfterSeconds: 90 * 24 * 3600 }
);

export default mongoose.models.TelemetryIncident ||
  mongoose.model<ITelemetryIncident>("TelemetryIncident", TelemetryIncidentSchema);
