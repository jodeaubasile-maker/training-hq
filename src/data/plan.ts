import { db } from './db';
import { registerPlanSeeder } from './seed';
import { today } from '../domain/dates';
import { generatePlan, rebuildPlan } from '../domain/hmPlan';
import { RACE_DATE, trainingPaces } from '../domain/pace';
import type { WeeklyTemplate } from './types';

registerPlanSeeder(async (wt: WeeklyTemplate, ref10kSec: number) => {
  await db.plan.bulkPut(generatePlan(today(), RACE_DATE, wt, trainingPaces(ref10kSec)));
});

/** Regenerates future sessions from the weekly template, keeping past, edited and completed ones. */
export async function rebuildFromToday(): Promise<void> {
  const t = today();
  const wt = (await db.weeklyTemplate.get('default'))!;
  const prof = (await db.profile.get('me'))!;
  if (t > RACE_DATE) return;
  const fresh = generatePlan(t, RACE_DATE, wt, trainingPaces(prof.baseline.ref10kSec));
  const merged = rebuildPlan(await db.plan.toArray(), fresh, t);
  await db.transaction('rw', db.plan, async () => {
    await db.plan.clear();
    await db.plan.bulkPut(merged);
  });
}
