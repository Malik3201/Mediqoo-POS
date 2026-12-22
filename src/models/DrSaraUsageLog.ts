import mongoose, { Schema, Document } from "mongoose";

export interface IDrSaraUsageLog extends Document {
  license_id: string;
  client_id: string;
  day_key: string; // YYYY-MM-DD in Asia/Karachi
  voice_seconds_used: number;
  voice_sessions_count: number;
  vision_scans_used: number;
  requests_used: number;
  estimated_cost_usd: number;
  last_event_at: Date;
  created_at: Date;
  updated_at: Date;
}

const DrSaraUsageLogSchema = new Schema<IDrSaraUsageLog>(
  {
    license_id: { type: String, required: true, index: true },
    client_id: { type: String, required: true, index: true },
    day_key: { type: String, required: true, index: true },
    voice_seconds_used: { type: Number, default: 0, min: 0 },
    voice_sessions_count: { type: Number, default: 0, min: 0 },
    vision_scans_used: { type: Number, default: 0, min: 0 },
    requests_used: { type: Number, default: 0, min: 0 },
    estimated_cost_usd: { type: Number, default: 0, min: 0 },
    last_event_at: { type: Date, default: Date.now },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
  }
);

DrSaraUsageLogSchema.index({ license_id: 1, day_key: 1 }, { unique: true });

export default mongoose.models.DrSaraUsageLog ||
  mongoose.model<IDrSaraUsageLog>("DrSaraUsageLog", DrSaraUsageLogSchema);
