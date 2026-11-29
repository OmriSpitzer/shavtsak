import { Schema, model } from 'mongoose';
import { RANKS, type DayStatus, type Rank, type UserType } from '../../shared/systemTypes.tsx';

export type HomePeriod = {
  start: Date
  end: Date
};

export type UserDocument = {
  name: string
  u_id: string
  m_id: string
  type: UserType
  rank: Rank | null
  qualifications: string[]
  weight: number
  days: Map<string, DayStatus>
  home: HomePeriod[]
};

const homePeriod = new Schema<HomePeriod>({
  start: { type: Date, required: true },
  end: { type: Date, required: true },
}, { _id: false });

const users = new Schema<UserDocument>({
  name: { type: String, required: true },
  u_id: { type: String, required: true, unique: true },
  m_id: { type: String, required: true, unique: true },
  type: { type: Number, required: true, enum: [1, 2, 3] },
  rank: { type: String, enum: [...RANKS, null], default: null },
  qualifications: { type: [String], default: [] },
  weight: { type: Number, default: 1 },
  days: {
    type: Map,
    of: { type: String, enum: ['home', 'miluim'] },
    default: () => new Map<string, DayStatus>(),
  },
  home: { type: [homePeriod], default: [] },
}, { collection: 'users' });

export const User = model<UserDocument>('User', users);
