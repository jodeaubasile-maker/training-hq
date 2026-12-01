import type { ComponentChildren } from 'preact';
import { match, useRoute, type Route } from './router';
import { PermissionsScreen, SettingsScreen } from './screens/settings/Settings';
import { Progress } from './screens/progress/Progress';
import { Overview } from './screens/overview/Overview';
import { ScreenshotImport } from './screens/health/ScreenshotImport';
import { HealthSync } from './screens/health/HealthSync';
import { HealthHome } from './screens/health/HealthHome';
import { NutritionHome } from './screens/nutrition/NutritionHome';
import { GymSessionScreen } from './screens/training/GymSession';
import { GymSummary } from './screens/training/GymSummary';
import { IntervalRunScreen } from './screens/training/IntervalRun';
import { RideLogScreen } from './screens/training/RideLog';
import { RunLogScreen } from './screens/training/RunLog';
import { TemplateEditor } from './screens/training/TemplateEditor';
import { TrainingHome, type TrainingTab } from './screens/training/TrainingHome';
import { BottomNav } from './ui/BottomNav';

type RouteDef = [pattern: string, render: (p: Record<string, string>, r: Route) => ComponentChildren];

/** First match wins: list literal paths before parameterised ones. */
export const routes: RouteDef[] = [
  ['/overview', () => <Overview />],
  ['/training', (_, r) => <TrainingHome tab={(r.query.get('tab') as TrainingTab) || 'gym'} />],
  ['/training/gym/:id', (p) => <GymSessionScreen id={p.id} />],
  ['/training/gym/:id/summary', (p) => <GymSummary id={p.id} />],
  ['/training/templates/:id', (p) => <TemplateEditor id={p.id} />],
  ['/training/run/new', () => <RunLogScreen />],
  ['/training/run/:id', (p) => <RunLogScreen id={p.id} />],
  ['/training/intervals', () => <IntervalRunScreen />],
  ['/training/ride/new', () => <RideLogScreen />],
  ['/training/ride/:id', (p) => <RideLogScreen id={p.id} />],
  ['/health', () => <HealthHome />],
  ['/health/sync', () => <HealthSync />],
  ['/health/screenshots', () => <ScreenshotImport />],
  ['/nutrition', () => <NutritionHome />],
  ['/progress', () => <Progress />],
  ['/settings', () => <SettingsScreen />],
  ['/settings/permissions', () => <PermissionsScreen />],
];

export function App() {
  const route = useRoute();
  let content: ComponentChildren = null;
  for (const [pattern, render] of routes) {
    const params = match(pattern, route.path);
    if (params) { content = render(params, route); break; }
  }
  return (
    <>
      <main class="app" key={route.path}>{content ?? routes[0][1]({}, route)}</main>
      <BottomNav path={route.path} />
    </>
  );
}
