import type { DayStatus } from '../../shared/systemTypes.tsx';
import { HOURS_AFTER_ASSIGNMENT } from './constants.tsx';
import type { Opening } from './opening.ts';
import type { Member } from './member.ts';
import type { ScheduleWindow, TimeRange } from './types.ts';

// Eligibility class
export class Eligibility {
  private readonly rankIds: ReadonlyMap<string, number>;
  private readonly window: ScheduleWindow | null;
  private readonly periodDays: readonly string[];

  constructor(
    rankIds: ReadonlyMap<string, number>, window: ScheduleWindow | null, periodDays: readonly string[]
  ) {
    this.rankIds = rankIds;
    this.window = window;
    this.periodDays = periodDays;
  }

  // Check if a member is eligible for a given opening
  isAllowed(member: Member, opening: Opening): boolean {
    const range = opening.range();

    // Range check
    if (!range || member.occupies(range)) return false;

    // Rank check
    if (!this.rankAllows(member, opening)) return false;

    // Qualifications check
    if (!this.qualificationsAllow(member, opening)) return false;

    // Day check
    if (!this.dayAllows(member, opening)) return false;

    // Last assignment check
    if (opening.requireBreak && !this.lastAssignmentAllows(member, range)) return false;
    return true;
  }

  // Check if a member's rank allows for the opening
  private rankAllows(member: Member, opening: Opening): boolean {
    const minimum = this.rankIds.get(opening.minRank);
    const maximum = this.rankIds.get(opening.maxRank);

    // Minimum and maximum check
    if (minimum === undefined || maximum === undefined || minimum > maximum) return false;

    // Rank check
    return member.rankId >= minimum && member.rankId <= maximum;
  }

  // Check if a member's qualifications allow for the opening
  private qualificationsAllow(member: Member, opening: Opening): boolean {
    return opening.qualifications.every((q) => member.qualifications.includes(q));
  }

  // Check if a member's day allows for the opening
  private dayAllows(member: Member, opening: Opening): boolean {
    // Window check
    if (this.window && (opening.day < this.window.startDate || opening.day > this.window.endDate)) return false;

    // Status check
    const status = member.days[opening.day];
    if (status !== 'home' && status !== 'miluim') return false;

    // Previous status check
    const previous = this.previousStatus(member, opening.day);
    if (status === 'miluim') return this.miluimAllows(opening, previous);

    // Home allows check
    return this.homeAllows(member, opening, previous);
  }

  // Check if the nearest shifts leave the required rest around the opening
  private lastAssignmentAllows(member: Member, range: TimeRange): boolean {
    const rest = HOURS_AFTER_ASSIGNMENT;
    const { previousEnd, nextStart } = member.nearestShift(range);
    if (previousEnd !== null && range.start < previousEnd + rest) return false;
    if (nextStart !== null && nextStart < range.end + rest) return false;
    return true;
  }

  // Get the previous status of a member for a given day
  private previousStatus(member: Member, day: string): DayStatus | null {
    const index = this.periodDays.indexOf(day);
    if (index <= 0) return null;

    // Get the previous status
    const status = member.days[this.periodDays[index - 1]];
    if (status !== 'home' && status !== 'miluim') return null;

    // Return the previous status
    return status;
  }

  // Check if a member's miluim allows for the opening
  private miluimAllows(opening: Opening, previous: DayStatus | null): boolean {
    if (previous !== 'home' || !this.window) return true;

    // Time check based on minimum work time
    const start = this.toMinutes(opening.startHour);
    const minimum = this.toMinutes(this.window.miluimMinWorkTime);
    if (start === null || minimum === null) return false;

    return start >= minimum;
  }

  // Check if a member's home allows for the opening
  private homeAllows(member: Member, opening: Opening, previous: DayStatus | null): boolean {
    if (previous !== 'miluim' || !this.window) return false;

    // Check if the opening is within the member's home stretch
    if (!member.home.some((stretch) => opening.day >= stretch.start && opening.day <= stretch.end)) return false;
    
    // Time check based on maximum work time
    const start = this.toMinutes(opening.startHour);
    const end = this.toMinutes(opening.endHour);
    const maximum = this.toMinutes(this.window.homeMaxWorkTime);
    if (start === null || end === null || maximum === null) return false;
    if (end <= start || start >= maximum) return false;
    return end <= maximum;
  }

  // Convert a clock time to minutes since midnight
  private toMinutes(hour: string): number | null {
    const match = /^(\d{2}):(\d{2})$/.exec(hour);

    // Check if the time is valid
    if (!match) return null;

    // Get the hours and minutes
    const hours = Number(match[1]);
    const minutes = Number(match[2]);

    // Check if the hours and minutes are valid
    if (hours > 23 || minutes > 59) return null;

    // Return the minutes since midnight
    return hours * 60 + minutes;
  }
}
