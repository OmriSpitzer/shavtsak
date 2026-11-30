import { MINUTES_IN_A_DAY } from './constants.tsx';
import type { TimeRange } from './member.ts';

const DAY_HOUR = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export function clockMinutes(hour: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hour);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

function stamp(day: string, hour: string): number | null {
  const match = DAY_HOUR.exec(`${day}T${hour}`);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const date = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  if (month < 1 || month > 12 || date < 1 || date > 31 || hours > 23 || minutes > 59) return null;
  const value = new Date(year, month - 1, date, hours, minutes, 0, 0);
  if (value.getFullYear() !== year || value.getMonth() !== month - 1 || value.getDate() !== date) return null;
  return value.getTime();
}

// One member-sized place on one job and day.
export class Opening {
  constructor(
    readonly jobId: string,
    readonly jobName: string,
    readonly day: string,
    readonly slot: number,
    readonly startHour: string,
    readonly endHour: string,
    readonly minRank: string,
    readonly maxRank: string,
    readonly qualifications: readonly string[],
  ) {}

  range(): TimeRange | null {
    const start = stamp(this.day, this.startHour);
    const end = stamp(this.day, this.endHour);
    if (start === null || end === null) return null;
    if (end <= start) return { start, end: end + MINUTES_IN_A_DAY * 60 * 1000 };
    return { start, end };
  }
}
