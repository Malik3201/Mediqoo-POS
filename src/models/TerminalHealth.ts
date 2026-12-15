import crypto from "node:crypto";
import mongoose, { Schema, Document } from "mongoose";

export type FleetRiskLevel = "healthy" | "warning" | "critical" | "suspicious";

export interface HealthFinding {
  code: string;
  severity: "critical" | "warning" | "suspicious";
  category: "crash" | "sync" | "backup" | "storage" | "performance" | "security" | "fbr" | "version";
  title: string;
  detail: string;
  recommended_action: string;
}

export interface ITerminalHealth extends Document {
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
  platform: string;
  app_version: string;
  os_release: string | null;
  last_heartbeat_at: Date;
  server_clock_skew_sec: number;
  uptime_sec: number;
  free_disk_mb: number | null;
  memory_mb: number | null;
  sync: {
    mode: string;
    connected: boolean;
    peers: number;
    health_state: string;
    pending_count: number;
    review_count: number;
    quarantined_count: number;
    main_app_version: string | null;
    last_error: string | null;
  };
  backup: {
    local_status: string | null;
    last_local_backup_at: string | null;
    cloud_status: string | null;
    last_cloud_backup_at: string | null;
    last_error: string | null;
    low_disk: boolean;
  };
  storage: {
    healthy: boolean;
    safe_mode: boolean;
    locked_collections: string[];
    critical_warnings_count: number;
    pending_journal_count: number;
  };
  performance: {
    avg_checkout_ms: number | null;
    max_checkout_ms: number | null;
    slow_checkout_count: number;
    print_count: number;
    slow_print_count: number;
    failed_print_count: number;
    crash_count_24h: number;
  };
  integrity: {
    products_count: number;
    negative_stock_count: number;
    invoices_24h: number;
    unresolved_cash_overrides: number;
    cash_override_shortfall_total: number;
    stock_losses_24h: number;
    manual_adjustments_24h: number;
    fbr_pending: number;
    fbr_rejected: number;
  };
  health_score: number;
  risk_level: FleetRiskLevel;
  active_findings: HealthFinding[];
  created_at: Date;
  updated_at: Date;
}

const HealthFindingSchema = new Schema<HealthFinding>(
  {
    code: { type: String, required: true },
    severity: { type: String, enum: ["critical", "warning", "suspicious"], required: true },
    category: {
      type: String,
      enum: ["crash", "sync", "backup", "storage", "performance", "security", "fbr", "version"],
      required: true,
    },
    title: { type: String, required: true },
    detail: { type: String, required: true },
    recommended_action: { type: String, required: true },
  },
  { _id: false }
);

const TerminalHealthSchema = new Schema<ITerminalHealth>(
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
    machine_id: { type: String, required: true },
    terminal_number: { type: Number, default: null },
    role: { type: String, enum: ["main", "client"], default: "main" },
    hostname: { type: String, default: null },
    platform: { type: String, default: "desktop" },
    app_version: { type: String, default: "unknown" },
    os_release: { type: String, default: null },
    last_heartbeat_at: { type: Date, default: () => new Date(), index: true },
    server_clock_skew_sec: { type: Number, default: 0 },
    uptime_sec: { type: Number, default: 0 },
    free_disk_mb: { type: Number, default: null },
    memory_mb: { type: Number, default: null },
    sync: {
      mode: { type: String, default: "idle" },
      connected: { type: Boolean, default: false },
      peers: { type: Number, default: 0 },
      health_state: { type: String, default: "connected_verified" },
      pending_count: { type: Number, default: 0 },
      review_count: { type: Number, default: 0 },
      quarantined_count: { type: Number, default: 0 },
      main_app_version: { type: String, default: null },
      last_error: { type: String, default: null },
    },
    backup: {
      local_status: { type: String, default: null },
      last_local_backup_at: { type: String, default: null },
      cloud_status: { type: String, default: null },
      last_cloud_backup_at: { type: String, default: null },
      last_error: { type: String, default: null },
      low_disk: { type: Boolean, default: false },
    },
    storage: {
      healthy: { type: Boolean, default: true },
      safe_mode: { type: Boolean, default: false },
      locked_collections: { type: [String], default: [] },
      critical_warnings_count: { type: Number, default: 0 },
      pending_journal_count: { type: Number, default: 0 },
    },
    performance: {
      avg_checkout_ms: { type: Number, default: null },
      max_checkout_ms: { type: Number, default: null },
      slow_checkout_count: { type: Number, default: 0 },
      print_count: { type: Number, default: 0 },
      slow_print_count: { type: Number, default: 0 },
      failed_print_count: { type: Number, default: 0 },
      crash_count_24h: { type: Number, default: 0 },
    },
    integrity: {
      products_count: { type: Number, default: 0 },
      negative_stock_count: { type: Number, default: 0 },
      invoices_24h: { type: Number, default: 0 },
      unresolved_cash_overrides: { type: Number, default: 0 },
      cash_override_shortfall_total: { type: Number, default: 0 },
      stock_losses_24h: { type: Number, default: 0 },
      manual_adjustments_24h: { type: Number, default: 0 },
      fbr_pending: { type: Number, default: 0 },
      fbr_rejected: { type: Number, default: 0 },
    },
    health_score: { type: Number, default: 100, index: true },
    risk_level: {
      type: String,
      enum: ["healthy", "warning", "critical", "suspicious"],
      default: "healthy",
      index: true,
    },
    active_findings: { type: [HealthFindingSchema], default: [] },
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

// Fixed 1 document per seat — never grows beyond active seat count
TerminalHealthSchema.index({ license_id: 1, machine_id: 1 }, { unique: true });
TerminalHealthSchema.index({ risk_level: 1, last_heartbeat_at: -1 });

export default mongoose.models.TerminalHealth ||
  mongoose.model<ITerminalHealth>("TerminalHealth", TerminalHealthSchema);
