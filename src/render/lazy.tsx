/**
 * Lazy-loaded scene entry points. Three.js and the scene code load in a
 * separate chunk, so the title screen and menus appear quickly on phones.
 */
import { lazy, Suspense, type ComponentProps } from 'react';
import { LoadingScreen } from '../ui/LoadingScreen';

const YardSceneLazy = lazy(() => import('./YardScene').then((m) => ({ default: m.YardScene })));
const LineSceneLazy = lazy(() => import('./LineScene').then((m) => ({ default: m.LineScene })));
const GradeSceneLazy = lazy(() => import('./LineScene').then((m) => ({ default: m.GradeScene })));

function Loading() {
  return <LoadingScreen />;
}

export function YardScene(props: ComponentProps<typeof YardSceneLazy>) {
  return <Suspense fallback={<Loading />}><YardSceneLazy {...props} /></Suspense>;
}
export function LineScene(props: ComponentProps<typeof LineSceneLazy>) {
  return <Suspense fallback={<Loading />}><LineSceneLazy {...props} /></Suspense>;
}
export function GradeScene(props: ComponentProps<typeof GradeSceneLazy>) {
  return <Suspense fallback={<Loading />}><GradeSceneLazy {...props} /></Suspense>;
}
