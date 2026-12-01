import type { ComponentChildren } from 'preact';
import { match, useRoute, type Route } from './router';
import { GymSessionScreen } from './screens/training/GymSession';
import { GymSummary } from './screens/training/GymSummary';
import { TemplateEditor } from './screens/training/TemplateEditor';
import { TrainingHome, type TrainingTab } from './screens/training/TrainingHome';
import { BottomNav } from './ui/BottomNav';
import { Header } from './ui/kit';

type RouteDef = [pattern: string, render: (p: Record<string, string>, r: Route) => ComponentChildren];

/** Screens register here; later modules push their own routes before render. */
export const routes: RouteDef[] = [
  ['/overview', () => <Header title="Overview" />],
  ['/training', (_, r) => <TrainingHome tab={(r.query.get('tab') as TrainingTab) || 'gym'} />],
  ['/training/gym/:id', (p) => <GymSessionScreen id={p.id} />],
  ['/training/gym/:id/summary', (p) => <GymSummary id={p.id} />],
  ['/training/templates/:id', (p) => <TemplateEditor id={p.id} />],
  ['/health', () => <Header title="Health" />],
  ['/nutrition', () => <Header title="Nutrition" />],
  ['/progress', () => <Header title="Progress" />],
  ['/settings', () => <Header title="Settings" />],
];

export function App() {
  const route = useRoute();
  let content: ComponentChildren = null;
  for (let i = routes.length - 1; i >= 0; i--) {
    const [pattern, render] = routes[i];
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
