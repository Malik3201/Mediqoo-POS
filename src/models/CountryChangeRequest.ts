import mongoose, { Schema, Document } from "mongoose";
import crypto from "crypto";

export interface ICountryChangeRequest extends Document {
  id: string;
  client_id: string;
  license_id: string;
  license_key: string;
  pharmacy_name: string;
  current_country: "PK" | "GH";
  requested_country: "PK" | "GH";
  current_profile_version: number;
  requested_profile_version: number;
  status: "pending" | "approved" | "rejected";
  reason?: string | null;
  device_id?: string | null;
  seat_id?: string | null;
  app_version?: string | null;
  requested_by?: string | null;
  requested_at: Date;
  compatibility_checks: {
    has_posted_transactions: boolean;
    isolated_workspace_required: boolean;
    tax_engine_ready: boolean;
    catalog_status: string;
    app_version?: string | null;
  };
  approved_workspace_id?: string | null;
  decided_at?: Date | null;
  decided_by?: string | null;
  rejection_reason?: string | null;
  admin_notes?: string | null;
  created_at: Date;
  updated_at: Date;
}

const CountryChangeRequestSchema = new Schema<ICountryChangeRequest>(
  {
    id: { type: String, default: () => crypto.randomUUID(), unique: true, index: true },
    client_id: { type: String, required: true, index: true },
    license_id: { type: String, required: true, index: true },
    license_key: { type: String, required: true },
    pharmacy_name: { type: String, required: true },
    current_country: { type: String, enum: ["PK", "GH"], required: true, default: "PK" },
    requested_country: { type: String, enum: ["PK", "GH"], required: true },
    current_profile_version: { type: Number, default: 1 },
    requested_profile_version: { type: Number, default: 1 },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    reason: { type: String, default: null },
    device_id: { type: String, default: null },
    seat_id: { type: String, default: null },
    app_version: { type: String, default: null },
    requested_by: { type: String, default: null },
    requested_at: { type: Date, default: Date.now },
    compatibility_checks: {
      has_posted_transactions: { type: Boolean, default: false },
      isolated_workspace_required: { type: Boolean, default: true },
      tax_engine_ready: { type: Boolean, default: false },
      catalog_status: { type: String, default: "pending_import" },
      app_version: { type: String, default: null },
    },
    approved_workspace_id: { type: String, default: null },
    decided_at: { type: Date, default: null },
    decided_by: { type: String, default: null },
    rejection_reason: { type: String, default: null },
    admin_notes: { type: String, default: null },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    toJSON: {
      virtuals: true,
      transform: function (_doc, ret) {
        delete (ret as any)._id;
        delete (ret as any).__v;
        return ret;
      },
    },
  }
);

// Guarantee at most ONE pending country-change request per license at the DB level (idempotent!).
CountryChangeRequestSchema.index(
  { license_id: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: { status: "pending" },
  }
);

export default mongoose.models.CountryChangeRequest ||
  mongoose.model<ICountryChangeRequest>("CountryChangeRequest", CountryChangeRequestSchema);
