import { format, addDays, parseISO, startOfWeek } from 'date-fns';
import {
  Tutor,
  Reservation,
  ALL_PERIODS,
  WeeklySchedule,
  SemesterKey,
  SEM1_START_DATE,
  SEM1_END_DATE,
  SEM2_START_DATE,
  SEM2_END_DATE,
  RECOVERED_SEM1_SCHEDULES
} from '../types';

export function parseDateSafe(dateStr: string): Date {
  if (!dateStr) return new Date();
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return parseISO(dateStr);
  }
  return new Date(dateStr);
}

export const PERIOD_START_TIMES: Record<number, string> = {
  1: "08:50",
  2: "09:50",
  3: "10:50",
  4: "11:50",
  0: "12:40",
  5: "13:40",
  6: "14:40",
  7: "15:40"
};

/**
 * Returns the semester key for dateStr, or null if outside active working dates (2026-04-28 ~ 2026-12-31).
 */
export function getSemesterForDate(dateStr: string): SemesterKey | null {
  if (dateStr >= SEM1_START_DATE && dateStr <= SEM1_END_DATE) return 'sem1';
  if (dateStr >= SEM2_START_DATE && dateStr <= SEM2_END_DATE) return 'sem2';
  return null;
}

/**
 * Returns true if any weekday (Mon-Fri) of the given Monday weekStart falls inside 2026-04-28 ~ 2026-12-31.
 */
export function isWeekWithinActivePeriod(weekStartStr: string): boolean {
  const weekEndStr = format(addDays(parseDateSafe(weekStartStr), 4), 'yyyy-MM-dd');
  return weekEndStr >= SEM1_START_DATE && weekStartStr <= SEM2_END_DATE;
}

/**
 * Returns a tutor's base weekly schedule for the given semester.
 */
export function getTutorSemesterSchedule(tutor: Tutor, semester: SemesterKey): WeeklySchedule {
  if (semester === 'sem1') {
    return tutor.semesterSchedules?.sem1 ?? RECOVERED_SEM1_SCHEDULES[tutor.id] ?? {};
  }
  return tutor.semesterSchedules?.sem2 ?? tutor.workSchedule ?? {};
}

/**
 * Returns the base weekly schedule applicable to dateStr, or null if outside active period.
 */
export function getBaseScheduleForDate(tutor: Tutor, dateStr: string): WeeklySchedule | null {
  const semester = getSemesterForDate(dateStr);
  if (!semester) return null;
  return getTutorSemesterSchedule(tutor, semester);
}

/**
 * Returns all scheduled periods for the tutor on dateStr.
 * Dates outside 2026-04-28 ~ 2026-12-31 or on weekends always return [].
 */
export function getScheduledPeriodsForDate(tutor: Tutor, dateStr: string): number[] {
  const semester = getSemesterForDate(dateStr);
  if (!semester) return [];

  const dayDate = parseDateSafe(dateStr);
  const dayIdx = (dayDate.getDay() + 6) % 7; // Monday = 0
  if (dayIdx < 0 || dayIdx > 4) return [];

  const mon = format(startOfWeek(dayDate, { weekStartsOn: 1 }), 'yyyy-MM-dd');
  const overrideDay = tutor.weekOverrides?.[mon]?.[dayIdx];
  if (overrideDay !== undefined) {
    return overrideDay;
  }

  const baseSchedule = getTutorSemesterSchedule(tutor, semester);
  return baseSchedule[dayIdx] ?? [];
}

/**
 * Returns true if the given period on dateStr has already started or ended relative to `now`.
 */
export function isPeriodInPast(dateStr: string, period: number, now: Date = new Date()): boolean {
  const todayStr = format(now, 'yyyy-MM-dd');
  if (dateStr < todayStr) return true;
  if (dateStr > todayStr) return false;

  const nowTime = format(now, 'HH:mm');
  const startTime = PERIOD_START_TIMES[period];
  if (!startTime) return true;

  // If current time is equal to or past the period start time, it cannot be reserved.
  return nowTime >= startTime;
}

/**
 * Checks if the tutor is scheduled to work on this day and period.
 */
export function isTutorScheduled(tutor: Tutor, dateStr: string, period: number): boolean {
  return getScheduledPeriodsForDate(tutor, dateStr).includes(period);
}

/**
 * Checks if there is already an existing reservation for this tutor, date, and period.
 */
export function isSlotBooked(
  reservations: Reservation[],
  tutorId: string,
  dateStr: string,
  period: number,
  excludeReservationId?: string
): boolean {
  return reservations.some(
    r => r.tutorId === tutorId &&
         r.date === dateStr &&
         r.period === period &&
         (!excludeReservationId || r.id !== excludeReservationId)
  );
}

/**
 * Checks whether a slot is fully available for booking:
 * - Month is not closed
 * - Tutor is scheduled
 * - Time is in the future (not already passed)
 * - Slot is not already booked
 */
export function isSlotAvailable(
  dateStr: string,
  period: number,
  tutor: Tutor,
  reservations: Reservation[],
  closedMonths?: string[],
  now: Date = new Date(),
  excludeReservationId?: string
): boolean {
  const monthStr = dateStr.substring(0, 7);
  if (closedMonths?.includes(monthStr)) return false;

  if (!isTutorScheduled(tutor, dateStr, period)) return false;
  if (isPeriodInPast(dateStr, period, now)) return false;
  if (isSlotBooked(reservations, tutor.id, dateStr, period, excludeReservationId)) return false;

  return true;
}

/**
 * Finds the earliest available slot from current date/time for the specified tutor.
 * Considers current time, working schedules, existing bookings, and closed months.
 */
export function findEarliestAvailableSlot(
  tutor: Tutor,
  reservations: Reservation[],
  closedMonths?: string[],
  now: Date = new Date(),
  maxDaysAhead: number = 30
): { date: string; period: number } | null {
  for (let offset = 0; offset < maxDaysAhead; offset++) {
    const candidateDate = addDays(now, offset);
    const dayIdx = (candidateDate.getDay() + 6) % 7;
    if (dayIdx < 0 || dayIdx > 4) continue; // Skip weekends

    const dateStr = format(candidateDate, 'yyyy-MM-dd');
    const monthStr = dateStr.substring(0, 7);
    if (closedMonths?.includes(monthStr)) continue;

    // Check all periods in chronological order (1, 2, 3, 4, lunch(0), 5, 6, 7)
    for (const p of ALL_PERIODS) {
      if (isSlotAvailable(dateStr, p, tutor, reservations, closedMonths, now)) {
        return { date: dateStr, period: p };
      }
    }
  }

  // Fallback: If no slot available in maxDaysAhead, find the first scheduled slot from tomorrow
  for (let offset = 1; offset < maxDaysAhead; offset++) {
    const candidateDate = addDays(now, offset);
    const dayIdx = (candidateDate.getDay() + 6) % 7;
    if (dayIdx < 0 || dayIdx > 4) continue;

    const dateStr = format(candidateDate, 'yyyy-MM-dd');
    for (const p of ALL_PERIODS) {
      if (isTutorScheduled(tutor, dateStr, p)) {
        return { date: dateStr, period: p };
      }
    }
  }

  return null;
}
