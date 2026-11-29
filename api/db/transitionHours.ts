import { Schema, model } from 'mongoose';

// One schedule window for the algorithm. Work times are clock times, not dates.
export type TransitionHoursDocument = {
  homeMaxWorkTime: string
  miluimMinWorkTime: string
  startDate: Date
  endDate: Date
};

const transitionHours = new Schema<TransitionHoursDocument>({
  homeMaxWorkTime: { type: String, required: true },
  miluimMinWorkTime: { type: String, required: true },
  startDate: { type: Date, required: true },
  endDate: { type: Date, required: true },
}, { collection: 'transitionHours' });

export const TransitionHours = model<TransitionHoursDocument>('TransitionHours', transitionHours);
