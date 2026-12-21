export interface SchoolEvent {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  description?: string;
  createdAt: any;
}

export type ReservationType = 'priority' | 'normal';

export type WeeklySchedule = { [dayIndex: number]: number[] };
export type SemesterKey = 'sem1' | 'sem2';

export const SEM1_START_DATE = '2026-04-28';
export const SEM1_END_DATE = '2026-08-12';
export const SEM2_START_DATE = '2026-08-13';
export const SEM2_END_DATE = '2026-12-31';

// Recovered from 1st semester weekOverrides and reservation history (total 756h with sem2)
export const RECOVERED_SEM1_SCHEDULES: Record<string, WeeklySchedule> = {
  tutor1: { 0: [1, 2, 3, 4], 1: [1, 2, 3, 4], 2: [5, 6, 7], 3: [], 4: [5, 6, 7] },
  tutor2: { 0: [5, 6, 7], 1: [5, 6, 7], 2: [], 3: [1, 2, 3, 4], 4: [1, 2, 3, 4] },
};

export interface Tutor {
  id: string;
  name: string;
  isActive: boolean;
  workSchedule: WeeklySchedule; // Legacy/2nd-semester default weekly schedule
  semesterSchedules?: {
    sem1?: WeeklySchedule; // 2026-04-28 ~ 2026-08-12
    sem2?: WeeklySchedule; // 2026-08-13 ~ 2026-12-31
  };
  weekOverrides?: { [weekStart: string]: WeeklySchedule }; // Optional overrides for specific weeks
}

export interface Reservation {
  id: string;
  tutorId: string;
  date: string; // YYYY-MM-DD
  period: number; // 0 (점심시간) or 1-7
  reason: string;
  category: string;
  classInfo?: string;
  subjectInfo?: string;
  locationInfo?: string;
  otherDetail?: string;
  type: ReservationType;
  teacherName: string;
  recurrenceId?: string;
  createdAt: any;
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: 'create' | 'update' | 'delete' | 'list' | 'get' | 'write';
  path: string | null;
  authInfo: any;
}

export const LUNCH_PERIOD = 0;

export const ALL_PERIODS = [1, 2, 3, 4, 0, 5, 6, 7] as const;

export const PERIOD_TIMES: Record<number | string, string> = {
  1: "08:50",
  2: "09:50",
  3: "10:50",
  4: "11:50",
  0: "12:40",
  l: "점심시간",
  5: "13:40",
  6: "14:40",
  7: "15:40"
};

export const DAYS = ["월", "화", "수", "목", "금"];

export function getPeriodLabel(period: number): string {
  if (period === 0) return '점심';
  return `${period}교시`;
}

export function getPeriodFullLabel(period: number): string {
  if (period === 0) return '점심시간 (12:40)';
  return `${period}교시 (${PERIOD_TIMES[period] || ''})`;
}

export function comparePeriods(p1: number, p2: number): number {
  const idx1 = ALL_PERIODS.indexOf(p1 as any);
  const idx2 = ALL_PERIODS.indexOf(p2 as any);
  return (idx1 === -1 ? p1 : idx1) - (idx2 === -1 ? p2 : idx2);
}

export function formatPeriodsSummary(periods: number[]): string {
  if (!periods || periods.length === 0) return '';
  const uniquePeriods = Array.from(new Set(periods)).sort(comparePeriods);
  if (uniquePeriods.length === 0) return '';

  // Contiguous grouping according to ALL_PERIODS: [1, 2, 3, 4, 0, 5, 6, 7]
  const groups: number[][] = [];
  let currentGroup: number[] = [];

  for (let i = 0; i < uniquePeriods.length; i++) {
    const p = uniquePeriods[i];
    if (currentGroup.length === 0) {
      currentGroup.push(p);
    } else {
      const prevP = currentGroup[currentGroup.length - 1];
      const prevIdx = ALL_PERIODS.indexOf(prevP as any);
      const currIdx = ALL_PERIODS.indexOf(p as any);

      if (currIdx === prevIdx + 1) {
        currentGroup.push(p);
      } else {
        groups.push(currentGroup);
        currentGroup = [p];
      }
    }
  }
  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }

  // If no lunch (0) is included, maintain concise standard format: e.g. "1~4교시" or "1~2, 6~7교시"
  if (!uniquePeriods.includes(0)) {
    const numberRanges = groups.map(group => {
      const start = group[0];
      const end = group[group.length - 1];
      return start === end ? `${start}` : `${start}~${end}`;
    });
    return `${numberRanges.join(', ')}교시`;
  }

  // If lunch (0) IS included: e.g. "3교시~점심시간", "4교시~점심시간", "점심시간~5교시", "점심시간"
  const formattedGroups = groups.map(group => {
    const start = group[0];
    const end = group[group.length - 1];

    if (group.length === 1) {
      if (start === 0) return '점심시간';
      return `${start}교시`;
    }

    if (end === 0) {
      return `${start}교시~점심시간`;
    }

    if (start === 0) {
      return `점심시간~${end}교시`;
    }

    return `${start}~${end}교시`;
  });

  return formattedGroups.join(', ');
}

export const WORK_REPORT_PERIOD_TIMES: Record<number, { start: string; end: string }> = {
  1: { start: '08:40', end: '09:40' },
  2: { start: '09:40', end: '10:40' },
  3: { start: '10:40', end: '11:40' },
  4: { start: '11:40', end: '12:40' },
  0: { start: '12:40', end: '13:40' },
  5: { start: '13:40', end: '14:40' },
  6: { start: '14:40', end: '15:40' },
  7: { start: '15:40', end: '16:40' },
};

export function formatWorkTimeRanges(periods: number[]): string[] {
  if (!periods || periods.length === 0) return [];
  const uniquePeriods = Array.from(new Set(periods)).sort(comparePeriods);
  if (uniquePeriods.length === 0) return [];

  const groups: number[][] = [];
  let currentGroup: number[] = [];

  for (let i = 0; i < uniquePeriods.length; i++) {
    const p = uniquePeriods[i];
    if (currentGroup.length === 0) {
      currentGroup.push(p);
    } else {
      const prevP = currentGroup[currentGroup.length - 1];
      const prevIdx = ALL_PERIODS.indexOf(prevP as any);
      const currIdx = ALL_PERIODS.indexOf(p as any);

      if (currIdx === prevIdx + 1) {
        currentGroup.push(p);
      } else {
        groups.push(currentGroup);
        currentGroup = [p];
      }
    }
  }
  if (currentGroup.length > 0) {
    groups.push(currentGroup);
  }

  return groups
    .map(group => {
      const first = WORK_REPORT_PERIOD_TIMES[group[0]];
      const last = WORK_REPORT_PERIOD_TIMES[group[group.length - 1]];
      if (!first || !last) return '';
      return `${first.start}~${last.end}`;
    })
    .filter(Boolean);
}

export function formatWorkTimeSummary(periods: number[]): string {
  return formatWorkTimeRanges(periods).join(', ');
}
