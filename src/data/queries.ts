import { db } from './db';
import { repo } from './repos';
import type { DayKey } from '../domain/dates';
import { weekday } from '../domain/dates';
import type { Exercise, GymSession, PlannedSession, WeeklyDay, WeeklyTemplate, WorkoutTemplate } from './types';

export const exerciseMap = async () => new Map<string, Exercise>((await db.exercises.toArray()).map((e) => [e.id, e]));
export const allTemplates = () => db.templates.toArray() as Promise<WorkoutTemplate[]>;
export const doneSessions = async () => (await db.gymSessions.where('status').equals('done').toArray()).sort((a, b) => a.date.localeCompare(b.date));
export const inProgressSession = async () => (await db.gymSessions.where('status').equals('in-progress').toArray())[0] ?? null;
export const weeklyTemplate = async () => (await db.weeklyTemplate.get('default')) as WeeklyTemplate;
export const profile = () => db.profile.get('me');
export const settings = () => db.settings.get('app');

export type DayPlan = { date: DayKey; planned: PlannedSession | null; weekly: WeeklyDay };

/** What is planned on a date: the dated plan when one exists, else the weekly template's day. */
export async function dayPlan(date: DayKey): Promise<DayPlan> {
  const wt = await weeklyTemplate();
  const planned = (await db.plan.where('date').equals(date).first()) ?? null;
  return { date, planned, weekly: wt.days[weekday(date)] };
}

export const plannedTemplateId = (d: DayPlan) => (d.planned ? d.planned.templateId : d.weekly.templateId);
export const plannedTitle = (d: DayPlan) => (d.planned ? d.planned.title : d.weekly.title);

export const sessions = repo(db.gymSessions);
export const templatesRepo = repo(db.templates);

export async function previousSessionOfTemplate(s: GymSession): Promise<GymSession | null> {
  if (!s.templateId) return null;
  const all = await doneSessions();
  return all.filter((x) => x.id !== s.id && x.templateId === s.templateId && x.date <= s.date).pop() ?? null;
}
