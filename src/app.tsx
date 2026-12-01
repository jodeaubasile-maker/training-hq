import { useRoute } from './router';
import { BottomNav } from './ui/BottomNav';
import { Header } from './ui/kit';

function Placeholder({ title }: { title: string }) {
  return <Header title={title} />;
}

export function App() {
  const route = useRoute();
  const top = '/' + (route.path.split('/')[1] || 'overview');
  const titles: Record<string, string> = { '/overview': 'Overview', '/training': 'Training', '/health': 'Health', '/nutrition': 'Nutrition', '/progress': 'Progress', '/settings': 'Settings' };
  return (
    <>
      <main class="app">
        <Placeholder title={titles[top] ?? 'Overview'} />
      </main>
      <BottomNav path={route.path} />
    </>
  );
}
