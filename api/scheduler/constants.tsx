// Values the scheduler uses when it fills open slots.
import { MILLISECONDS_IN_AN_HOUR } from '../globals.ts';

export const DEFAULT_ASSIGNMENT_WEIGHT = 1;

export const HEBREW_COLLATION = 'he';

export const MINUTES_IN_A_DAY = 24 * 60;

export const HOURS_AFTER_ASSIGNMENT = 8 * MILLISECONDS_IN_AN_HOUR;

export const AVAILABLE_DISTANCE = 6 * MILLISECONDS_IN_AN_HOUR;

export const DEFAULT_HORIZON = 3;