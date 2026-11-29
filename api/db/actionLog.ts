import { Schema, model } from 'mongoose';
import type { ActionKind } from '../../shared/systemTypes.tsx';

const ACTION_KINDS: ActionKind[] = [
  'users',
  'excelImport',
  'dayStatus',
  'jobs',
  'transitionHours',
  'scheduleRequest',
  'scheduleRun',
  'type2Approval',
];

export type ActionLogDocument = {
  at: Date
  authenticationId: string
  kind: ActionKind
  applied: boolean
  detail: unknown
};

const actionLog = new Schema<ActionLogDocument>({
  at: { type: Date, required: true, default: () => new Date() },
  authenticationId: { type: String, required: true },
  kind: { type: String, required: true, enum: ACTION_KINDS },
  applied: { type: Boolean, required: true },
  detail: { type: Schema.Types.Mixed, required: true },
}, { collection: 'actionLog' });

actionLog.index({ at: 1 });

export const ActionLog = model<ActionLogDocument>('ActionLog', actionLog);
