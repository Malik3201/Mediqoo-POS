import crypto from "node:crypto";
import mongoose, { Schema, Document } from "mongoose";

export type DiagnosticLogRequestStatus =
  | "pending"
  | "uploading"
  | "uploaded"
  | "failed"
  | "expired"
  | "cancelled";

export type DiagnosticLogTrigger = "admin_request" | "pos_manual" | "auto_critical";

export interface IDiagnosticLogRequest extends Document {
  id: string;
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
  app_version: string | null;
  trigger: DiagnosticLogTrigger;
  status: DiagnosticLogRequestStatus;
  requested_by: string | null;
  reason: string | null;
  include_hours: number;
  include_prev_log: boolean;
  r2_key: string | null;
  size_bytes: number;
  uncompressed_bytes: number;
  sha256: string | null;
  line_count: number;
  error_line_count: number;
  summary: Record<string, any>;
  failure_reason: string | null;
  requested_at: Date;
  uploaded_at: Date | null;
  expires_at: Date;
  r2_deleted_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

const DiagnosticLogRequestSchema = new Schema<IDiagnosticLogRequest>(
  {
    id: {
      type: String,
      default: () => crypto.randomUUID(),
      unique: true,
      index: true,
    },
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
    app_version: { type: String, default: null },
    trigger: {
      type: String,
      enum: ["admin_request", "pos_manual", "auto_critical"],
      default: "admin_request",
    },
    status: {
      type: String,
      enum: ["pending", "uploading", "uploaded", "failed", "expired", "cancelled"],
      default: "pending",
      index: true,
    },
    requested_by: { type: String, default: null },
    reason: { type: String, default: null },
    include_hours: { type: Number, default: 24 },
    include_prev_log: { type: Boolean, default: false },
    r2_key: { type: String, default: null, index: true },
    size_bytes: { type: Number, default: 0 },
    uncompressed_bytes: { type: Number, default: 0 },
    sha256: { type: String, default: null },
    line_count: { type: Number, default: 0 },
    error_line_count: { type: Number, default: 0 },
    summary: { type: Schema.Types.Mixed, default: {} },
    failure_reason: { type: String, default: null },
    requested_at: { type: Date, default: () => new Date() },
    uploaded_at: { type: Date, default: null },
    expires_at: {
      type: Date,
      default: () => new Date(Date.now() + 14 * 24 * 3600 * 1000),
      index: true,
    },
    r2_deleted_at: { type: Date, default: null },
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

DiagnosticLogRequestSchema.index({ license_id: 1, machine_id: 1, status: 1, requested_at: -1 });
// MongoDB TTL cleans up metadata 30 days after requested_at (R2 object is deleted at expires_at = 14 days)
DiagnosticLogRequestSchema.index(
  { requested_at: 1 },
  { expireAfterSeconds: 30 * 24 * 3600 }
);

export default mongoose.models.DiagnosticLogRequest ||
  mongoose.model<IDiagnosticLogRequest>("DiagnosticLogRequest", DiagnosticLogRequestSchema);
