import type { JSX } from 'preact';
import { navigate } from '../../router';
import { Header, Segmented } from '../../ui/kit';
import { GymPane } from './GymPane';
import { BikePane, RunPane } from './RunPane';
import { PlanPane } from './PlanPane';

export type TrainingTab = 'gym' | 'run' | 'bike' | 'plan';
const panes: Record<TrainingTab, (() => JSX.Element | null) | undefined> = { gym: GymPane, run: RunPane, bike: BikePane, plan: PlanPane };

export function TrainingHome({ tab }: { tab: TrainingTab }) {
  const Pane = panes[tab];
  return (
    <>
      <Header title="Training" />
      <div style={{ marginBottom: 14 }}>
        <Segmented label="Training type" value={tab} onChange={(v) => navigate(v === 'gym' ? '/training' : `/training?tab=${v}`, true)}
          options={[{ value: 'gym', label: 'Gym' }, { value: 'run', label: 'Run' }, { value: 'bike', label: 'Bike' }, { value: 'plan', label: 'Plan' }]} />
      </div>
      {Pane ? <Pane /> : <div class="empty">Coming soon</div>}
    </>
  );
}
