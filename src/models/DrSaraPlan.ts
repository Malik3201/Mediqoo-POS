import mongoose, { Schema, Document } from "mongoose";
import crypto from "crypto";

export interface IDrSaraPlan extends Document {
  id: string;
  code: string;
  name: string;
  description: string;
  monthly_price_pkr: number;
  daily_voice_seconds: number;
  daily_vision_scans: number;
  daily_requests: number;
  is_free_trial: boolean;
  /** Free-tier progressive decay schedule (day 1 heavy -> tapers daily to protect API margin). */
  day1_voice_seconds: number;
  day1_vision_scans: number;
  day1_requests: number;
  day2_voice_seconds: number;
  day2_vision_scans: number;
  day2_requests: number;
  day3_voice_seconds: number;
  day3_vision_scans: number;
  day3_requests: number;
  enabled: boolean;
  sort_order: number;
  created_at: Date;
  updated_at: Date;
}

const DrSaraPlanSchema = new Schema<IDrSaraPlan>(
  {
    id: { type: String, default: () => crypto.randomUUID(), unique: true, index: true },
    code: { type: String, required: true, unique: true, trim: true, lowercase: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "", trim: true },
    monthly_price_pkr: { type: Number, default: 0, min: 0 },
    daily_voice_seconds: { type: Number, default: 120, min: 0 },
    daily_vision_scans: { type: Number, default: 3, min: 0 },
    daily_requests: { type: Number, default: 10, min: 0 },
    is_free_trial: { type: Boolean, default: false },
    day1_voice_seconds: { type: Number, default: 900, min: 0 },
    day1_vision_scans: { type: Number, default: 25, min: 0 },
    day1_requests: { type: Number, default: 80, min: 0 },
    day2_voice_seconds: { type: Number, default: 420, min: 0 },
    day2_vision_scans: { type: Number, default: 12, min: 0 },
    day2_requests: { type: Number, default: 40, min: 0 },
    day3_voice_seconds: { type: Number, default: 240, min: 0 },
    day3_vision_scans: { type: Number, default: 6, min: 0 },
    day3_requests: { type: Number, default: 20, min: 0 },
    enabled: { type: Boolean, default: true },
    sort_order: { type: Number, default: 0 },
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

export default mongoose.models.DrSaraPlan ||
  mongoose.model<IDrSaraPlan>("DrSaraPlan", DrSaraPlanSchema);
