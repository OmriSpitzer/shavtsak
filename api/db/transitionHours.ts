import { Schema, model } from 'mongoose';

export type TransitionHoursDocument = {
  minimumHour: string
  latestHour: string
};

const transitionHoursSchema = new Schema<TransitionHoursDocument>({
  minimumHour: { type: String, required: true },
  latestHour: { type: String, required: true },
}, { collection: 'transitionHours' });

export const TransitionHours = model('TransitionHours', transitionHoursSchema);
