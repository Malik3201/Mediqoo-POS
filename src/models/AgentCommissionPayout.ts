import mongoose, { Schema, Document } from "mongoose";
import crypto from "crypto";

export interface IAgentCommissionPayout extends Document {
  id: string;
  payout_code: string;
  agent_user_id: string;
  agent_code: string;
  agent_name: string;
  amount: number;
  method: string;
  reference?: string;
  notes?: string;
  paid_at: Date;
  recorded_by: string;
  recorded_by_name: string;
  /** Official Agent Payout Voucher number (e.g. APV-2026-0001). */
  voucher_number?: string | null;
  voucher_issued_at?: Date | null;
  voucher_generated_by?: string | null;
  verification_hash?: string | null;
  payout_account_snapshot?: string;
  period_label?: string;
  linked_lead_ids?: string[];
  earned_snapshot?: number | null;
  paid_before_snapshot?: number | null;
  balance_before?: number | null;
  balance_after?: number | null;
  email_status?: "not_sent" | "sent" | "failed" | "skipped";
  email_sent_at?: Date | null;
  email_recipient?: string | null;
  email_error?: string | null;
  email_attempt_count?: number;
  created_at: Date;
  updated_at: Date;
}

const AgentCommissionPayoutSchema = new Schema<IAgentCommissionPayout>(
  {
    id: { type: String, default: () => crypto.randomUUID(), unique: true, index: true },
    payout_code: { type: String, required: true, unique: true, index: true },
    agent_user_id: { type: String, required: true, index: true },
    agent_code: { type: String, required: true },
    agent_name: { type: String, required: true },
    amount: { type: Number, required: true },
    method: { type: String, default: "Bank Transfer" },
    reference: { type: String, default: "" },
    notes: { type: String, default: "" },
    paid_at: { type: Date, default: Date.now },
    recorded_by: { type: String, required: true },
    recorded_by_name: { type: String, required: true },
    voucher_number: { type: String, unique: true, sparse: true, index: true },
    voucher_issued_at: { type: Date, default: null },
    voucher_generated_by: { type: String, default: null },
    verification_hash: { type: String, default: null },
    payout_account_snapshot: { type: String, default: "" },
    period_label: { type: String, default: "" },
    linked_lead_ids: { type: [String], default: [] },
    earned_snapshot: { type: Number, default: null },
    paid_before_snapshot: { type: Number, default: null },
    balance_before: { type: Number, default: null },
    balance_after: { type: Number, default: null },
    email_status: {
      type: String,
      enum: ["not_sent", "sent", "failed", "skipped"],
      default: "not_sent",
    },
    email_sent_at: { type: Date, default: null },
    email_recipient: { type: String, default: null },
    email_error: { type: String, default: null },
    email_attempt_count: { type: Number, default: 0 },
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

AgentCommissionPayoutSchema.index({ agent_user_id: 1, paid_at: -1 });
AgentCommissionPayoutSchema.set("toObject", { virtuals: true });

export default mongoose.models.AgentCommissionPayout ||
  mongoose.model<IAgentCommissionPayout>("AgentCommissionPayout", AgentCommissionPayoutSchema);
