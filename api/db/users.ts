import { Schema, model } from 'mongoose';

export type UserDocument = {
  name: string
  rank: string | null
  qualifications: string[]
  status: string
  status_hours: number
  status_timestamp: Date | null
  status_tomorrow: string
  status_tomorrow_hours: number
  status_day_after_tomorrow: string
  status_day_after_tomorrow_hours: number
};

// User row for API mapping (lean docs, creates, updates).
export type UserDocuments = {
  name: string
  rank?: string | null
  qualifications?: string[]
  days?: Record<string, 'home' | 'miluim'> | Map<string, 'home' | 'miluim'>
  status_timestamp?: Date | string | null
  status?: 'home' | 'miluim' | 'go' | 'return'
  status_hours?: number
  status_tomorrow?: 'home' | 'miluim' | 'go' | 'return'
  status_tomorrow_hours?: number
  status_day_after_tomorrow?: 'home' | 'miluim' | 'go' | 'return'
  status_day_after_tomorrow_hours?: number
};

const users = new Schema<UserDocument>({
  name: { type: String, required: true, unique: true },
  rank: { type: String, default: null },
  qualifications: { type: [String], default: [] },
  status: { type: String, enum: ['home', 'miluim', 'return', 'go'], default: 'home' },
  status_hours: { type: Number, default: 0, min: 0, max: 23 },
  status_timestamp: { type: Date, default: null },
  status_tomorrow: { type: String, enum: ['home', 'miluim', "return", "go"], default: 'home' },
  status_tomorrow_hours: { type: Number, default: 0, min: 0, max: 23 },
  status_day_after_tomorrow: { type: String, enum: ['home', 'miluim', "return", "go"], default: 'home' },
  status_day_after_tomorrow_hours: { type: Number, default: 0, min: 0, max: 23 },
}, { collection: 'users' });

export const Users = model<UserDocument>('Users', users);
