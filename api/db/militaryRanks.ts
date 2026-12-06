import { Schema, model } from 'mongoose';

// rank_id groups ranks for comparison. Soldier is 1. מ״מ and רס״פ are both 2.
export type MilitaryRankDocument = {
  name: string
  rank: string
  rank_id: number
  color: string
};

const militaryRanks = new Schema<MilitaryRankDocument>({
  name: { type: String, required: true, unique: true, trim: true },
  rank: { type: String, required: true, unique: true, trim: true },
  rank_id: {
    type: Number,
    required: true,
    min: 1,
    validate: {
      validator: Number.isInteger,
      message: 'rank_id must be an integer',
    },
  },
  color: { type: String, trim: true, default: '' },
}, { collection: 'militaryRanks' });

export const MilitaryRanks = model<MilitaryRankDocument>('MilitaryRanks', militaryRanks);
