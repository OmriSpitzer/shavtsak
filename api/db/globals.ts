import { Schema, model } from 'mongoose';

// Global settings for the system.
export type GlobalsDocument = {
  homeMaxWorkTime: string
  miluimMinWorkTime: string
  startDate: Date
  endDate: Date
};

const globals = new Schema<GlobalsDocument>({
  homeMaxWorkTime: { type: String, required: true },
  miluimMinWorkTime: { type: String, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
}, { collection: 'globals' });

export const Globals = model<GlobalsDocument>('Globals', globals);
