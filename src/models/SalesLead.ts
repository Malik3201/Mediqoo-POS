import mongoose, { Schema, Document } from "mongoose";
import crypto from "crypto";

export type SalesLeadStatus = "coming_lead" | "completed" | "rejected";

export interface ISalesLead extends Document {
  id: string;
  lead_code: string;
  agent_user_id: string;
  agent_code: string;
  agent_name: string;
  license_id: string;
  license_key: string;
  client_id: string;
  project_id: string;
  client_name: string;
  pharmacy_name: string;
  phone?: string;
  city?: string;
  trial_days: number;
  status: SalesLeadStatus;
  /** Total verified deal value entered by Super Admin (PKR). */
  deal_amount: number;
  /** Commission percentage granted to the Sales Agent for this lead (0-100). */
  commission_pct: number;
  /** Exact commission earned by the Sales Agent (deal_amount * commission_pct / 100). */
  commission_amount: number;
  /** Verified license duration in days (null = lifetime) when completed. */
  verified_days?: number | null;
  /** Verified seats granted when completed. */
  verified_seats?: number;
  completed_at?: Date | null;
  completed_by?: string | null;
  completed_by_name?: string | null;
  rejected_at?: Date | null;
  rejected_reason?: string | null;
  admin_notes?: string;
  agent_notes?: string;
  /** Optional CRM next follow-up date. */
  follow_up_date?: Date | null;
  last_contacted_at?: Date | null;
  /** Celebration certificate code (e.g. CGR-0001). */
  congrats_code?: string | null;
  congrats_generated_at?: Date | null;
  /** Null until the agent views/dismisses the congratulations popup in /agent. */
  congrats_popup_seen_at?: Date | null;
  congrats_email_status?: "not_sent" | "sent" | "failed" | "skipped";
  congrats_email_sent_at?: Date | null;
  congrats_email_recipient?: string | null;
  congrats_email_error?: string | null;
  congrats_email_count?: number;
  created_at: Date;
  updated_at: Date;
}

const SalesLeadSchema = new Schema<ISalesLead>(
  {
    id: { type: String, default: () => crypto.randomUUID(), unique: true, index: true },
    lead_code: { type: String, required: true, unique: true, index: true },
    agent_user_id: { type: String, required: true, index: true },
    agent_code: { type: String, required: true, index: true },
    agent_name: { type: String, required: true },
    license_id: { type: String, required: true, unique: true, index: true },
    license_key: { type: String, required: true, index: true },
    client_id: { type: String, required: true, index: true },
    project_id: { type: String, required: true },
    client_name: { type: String, required: true },
    pharmacy_name: { type: String, required: true },
    phone: { type: String },
    city: { type: String },
    trial_days: { type: Number, default: 3 },
    status: {
      type: String,
      enum: ["coming_lead", "completed", "rejected"],
      default: "coming_lead",
      index: true,
    },
    deal_amount: { type: Number, default: 0 },
    commission_pct: { type: Number, default: 0 },
    commission_amount: { type: Number, default: 0 },
    verified_days: { type: Number, default: null },
    verified_seats: { type: Number, default: 1 },
    completed_at: { type: Date, default: null },
    completed_by: { type: String, default: null },
    completed_by_name: { type: String, default: null },
    rejected_at: { type: Date, default: null },
    rejected_reason: { type: String, default: null },
    admin_notes: { type: String, default: "" },
    agent_notes: { type: String, default: "" },
    follow_up_date: { type: Date, default: null },
    last_contacted_at: { type: Date, default: null },
    congrats_code: { type: String, unique: true, sparse: true, index: true },
    congrats_generated_at: { type: Date, default: null },
    congrats_popup_seen_at: { type: Date, default: null },
    congrats_email_status: {
      type: String,
      enum: ["not_sent", "sent", "failed", "skipped"],
      default: "not_sent",
    },
    congrats_email_sent_at: { type: Date, default: null },
    congrats_email_recipient: { type: String, default: null },
    congrats_email_error: { type: String, default: null },
    congrats_email_count: { type: Number, default: 0 },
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

SalesLeadSchema.index({ agent_user_id: 1, created_at: -1 });
SalesLeadSchema.index({ status: 1, created_at: -1 });
SalesLeadSchema.set("toObject", { virtuals: true });

export default mongoose.models.SalesLead || mongoose.model<ISalesLead>("SalesLead", SalesLeadSchema);
