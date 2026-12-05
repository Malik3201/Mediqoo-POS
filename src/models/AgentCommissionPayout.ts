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
