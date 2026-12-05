import { Schema, model } from 'mongoose';

export type QualificationDocument = {
  name: string
  english: string
};

const qualifications = new Schema<QualificationDocument>({
  name: { type: String, required: true, unique: true, trim: true },
  english: { type: String, required: true, unique: true, trim: true },
}, { collection: 'qualifications' });

export const Qualifications = model<QualificationDocument>('Qualifications', qualifications);
