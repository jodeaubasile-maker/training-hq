import { IconHealth, IconNutrition, IconOverview, IconProgress, IconTraining } from './icons';

const TABS = [
  { label: 'Overview', path: '/overview', Icon: IconOverview },
  { label: 'Training', path: '/training', Icon: IconTraining },
  { label: 'Health', path: '/health', Icon: IconHealth },
  { label: 'Nutrition', path: '/nutrition', Icon: IconNutrition },
  { label: 'Progress', path: '/progress', Icon: IconProgress },
];

export function BottomNav({ path }: { path: string }) {
  return (
    <nav class="nav" aria-label="Main">
      <ul>
        {TABS.map(({ label, path: p, Icon }) => {
          const active = path === p || path.startsWith(p + '/');
          return (
            <li>
              <a href={'#' + p} aria-current={active ? 'page' : undefined}>
                <Icon />
                <span>{label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
