import { Schema, model } from 'mongoose';
import { RANKS, type DayStatus, type Rank } from '../../shared/systemTypes.tsx';

export type UserDocument = {
  name: string
  u_id: string
  rank: Rank | null
  qualifications: string[]
  days: Map<string, DayStatus>
};

const users = new Schema<UserDocument>({
  name: { type: String, required: true },
  u_id: { type: String, required: true, unique: true },
  rank: { type: String, enum: [...RANKS, null], default: null },
  qualifications: { type: [String], default: [] },
  days: {
    type: Map,
    of: { type: String, enum: ['home', 'miluim'] },
    default: () => new Map<string, DayStatus>(),
  },
}, { collection: 'users' });

export const Users = model<UserDocument>('Users', users);
