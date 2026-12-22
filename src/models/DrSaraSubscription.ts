import mongoose, { Schema, Document } from "mongoose";
import crypto from "crypto";

export interface IDrSaraSubscription extends Document {
  id: string;
  license_id: string;
  client_id: string;
  /** Admin explicitly controls who sees the Dr. Sara button in POS (default FALSE). */
  enabled: boolean;
  plan_code: string;
  /** Set on first day the pharmacy actually uses/receives Dr. Sara (drives Day-1 heavy Free quota decay). */
  first_activated_at?: Date | null;
  billing_cycle_start?: Date | null;
  billing_cycle_end?: Date | null;
  /** Optional per-license overrides (null = inherit from plan). */
  custom_daily_voice_seconds?: number | null;
  custom_daily_vision_scans?: number | null;
  custom_daily_requests?: number | null;
  /** One-time top-up bonus credits granted by support (consumed after daily limit). */
  bonus_voice_seconds: number;
  bonus_vision_scans: number;
  bonus_requests: number;
  notes?: string;
  updated_by?: string;
  created_at: Date;
  updated_at: Date;
}

const DrSaraSubscriptionSchema = new Schema<IDrSaraSubscription>(
  {
    id: { type: String, default: () => crypto.randomUUID(), unique: true, index: true },
    license_id: { type: String, required: true, unique: true, index: true },
    client_id: { type: String, required: true, index: true },
    enabled: { type: Boolean, default: false },
    plan_code: { type: String, default: "free_trial", trim: true, lowercase: true },
    first_activated_at: { type: Date, default: null },
    billing_cycle_start: { type: Date, default: null },
    billing_cycle_end: { type: Date, default: null },
    custom_daily_voice_seconds: { type: Number, default: null, min: 0 },
    custom_daily_vision_scans: { type: Number, default: null, min: 0 },
    custom_daily_requests: { type: Number, default: null, min: 0 },
    bonus_voice_seconds: { type: Number, default: 0, min: 0 },
    bonus_vision_scans: { type: Number, default: 0, min: 0 },
    bonus_requests: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: "" },
    updated_by: { type: String, default: "" },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        delete (ret as any)._id;
        delete (ret as any).__v;
        return ret;
      },
    },
  }
);

export default mongoose.models.DrSaraSubscription ||
  mongoose.model<IDrSaraSubscription>("DrSaraSubscription", DrSaraSubscriptionSchema);
