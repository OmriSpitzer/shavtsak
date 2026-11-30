import type { DayStatus } from '../../shared/systemTypes.tsx';
import { clockMinutes, type Opening } from './opening.ts';
import type { Member } from './member.ts';

export type ScheduleWindow = {
  homeMaxWorkTime: string
  miluimMinWorkTime: string
  startDate: string
  endDate: string
};

export class Eligibility {
  constructor(
    private readonly rankIds: ReadonlyMap<string, number>,
    private readonly window: ScheduleWindow | null,
    private readonly periodDays: readonly string[],
  ) {}

  allows(member: Member, opening: Opening): boolean {
    const range = opening.range();
    if (!range || member.occupies(range)) return false;
    if (!this.rankAllows(member, opening)) return false;
    if (!this.qualificationsAllow(member, opening)) return false;
    if (!this.dayAllows(member, opening)) return false;
    return true;
  }

  private rankAllows(member: Member, opening: Opening): boolean {
    const minimum = this.rankIds.get(opening.minRank);
    const maximum = this.rankIds.get(opening.maxRank);
    if (minimum === undefined || maximum === undefined || minimum > maximum) return false;
    return member.rankId >= minimum && member.rankId <= maximum;
  }

  private qualificationsAllow(member: Member, opening: Opening): boolean {
    return opening.qualifications.every((qualification) => member.qualifications.includes(qualification));
  }

  private dayAllows(member: Member, opening: Opening): boolean {
    if (this.window && (opening.day < this.window.startDate || opening.day > this.window.endDate)) return false;
    const status = member.days[opening.day];
    if (status !== 'home' && status !== 'miluim') return false;
    const previous = this.previousStatus(member, opening.day);
    if (status === 'miluim') return this.miluimAllows(opening, previous);
    return this.homeAllows(member, opening, previous);
  }

  private previousStatus(member: Member, day: string): DayStatus | null {
    const index = this.periodDays.indexOf(day);
    if (index <= 0) return null;
    const status = member.days[this.periodDays[index - 1]];
    if (status !== 'home' && status !== 'miluim') return null;
    return status;
  }

  private miluimAllows(opening: Opening, previous: DayStatus | null): boolean {
    if (previous !== 'home' || !this.window) return true;
    const start = clockMinutes(opening.startHour);
    const minimum = clockMinutes(this.window.miluimMinWorkTime);
    if (start === null || minimum === null) return false;
    return start >= minimum;
  }

  private homeAllows(member: Member, opening: Opening, previous: DayStatus | null): boolean {
    if (previous !== 'miluim' || !this.window) return false;
    if (!member.home.some((stretch) => opening.day >= stretch.start && opening.day <= stretch.end)) return false;
    const start = clockMinutes(opening.startHour);
    const end = clockMinutes(opening.endHour);
    const maximum = clockMinutes(this.window.homeMaxWorkTime);
    if (start === null || end === null || maximum === null) return false;
    if (end <= start || start >= maximum) return false;
    return end <= maximum;
  }
}
