import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Tooltip } from 'radix-ui';
import { useStore } from './store';
import { boot } from './player';
import { useCompactToast, useKeys, useNarrow } from './hooks';
import { Backdrop } from './components/Backdrop';
import { ListPanel, PANEL } from './components/ListPanel';
import { TopBar } from './components/TopBar';
import { Stage } from './components/Stage';
import { Home } from './components/Home';
import { Deck } from './components/Deck';
import { ConnectDialog, PersonalDataDialog } from './components/ConnectDialog';
import { Toast } from './components/Overlays';

// three.js is the heavy part: it arrives after the page is already usable
const Scene = lazy(() => import('./components/Scene'));

/** No WebGL on this machine: the stage falls back to the flat album cover. */
class SceneGuard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { useStore.setState({ flat: true }); }
  render() { return this.state.failed ? null : this.props.children; }
}

export default function App() {
  const ready = useStore(s => s.ready);
  const fatal = useStore(s => s.fatal);
  const listOpen = useStore(s => s.listOpen);
  const focus = useStore(s => s.focus);
  const view = useStore(s => s.view);
  const visible3D = useStore(s => s.sceneOn || s.view === 'play');
  const [mounted3D, setMounted3D] = useState(false);
  useEffect(() => { if (visible3D) setMounted3D(true); }, [visible3D]);
  const narrow = useNarrow();
  const compactToast = useCompactToast();
  const immersed = focus && view === 'play';
  useEffect(() => { boot(); }, []);
  useEffect(() => {
    if (narrow) useStore.setState({ listOpen: false });
  }, [narrow]);
  useKeys();

  if (fatal) {
    return <p className="type-display grid h-full place-items-center px-8 text-center text-2xl text-accent">{fatal}</p>;
  }

  return (
    <MotionConfig reducedMotion="user">
      <Tooltip.Provider delayDuration={350} skipDelayDuration={250}>
      <Backdrop />
      {ready && (
        <>
          {(visible3D || mounted3D) && <SceneGuard>
            <Suspense fallback={null}><Scene /></Suspense>
          </SceneGuard>}
          <motion.div
            className="pointer-events-none relative z-20 grid h-full grid-rows-[auto_minmax(0,1fr)_auto] max-[900px]:!pl-0"
            initial={false}
            animate={{ paddingLeft: !immersed && listOpen ? PANEL : 0 }}
            transition={{ type: 'spring', stiffness: 260, damping: 32 }}
          >
            <TopBar />
            {/* only a fade: a page tells the 3D scene where the turntable belongs on it, and must not be measured while it is on the move.
                The page that comes is in the room, unseen, the moment the other starts to go: so the turntable knows at once where it is
                being carried to, and is on its way while the words change around it */}
            <div className="grid min-h-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)]">
              <AnimatePresence initial={false}>
                <motion.div
                  key={view}
                  className="col-start-1 row-start-1 grid min-h-0"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.23, delay: 0.08, ease: 'easeOut' } }}
                  exit={{ opacity: 0, transition: { duration: 0.18, ease: 'easeIn' } }}
                >
                  {view === 'home' ? <Home /> : <Stage />}
                </motion.div>
              </AnimatePresence>
            </div>
            <Deck />
          </motion.div>
          <ListPanel />
          {narrow && !listOpen && <div className="pointer-events-none fixed inset-x-3 top-[calc(env(safe-area-inset-top)+3.75rem)] z-40 flex justify-center"><Toast /></div>}
          {!narrow && compactToast && <div className="pointer-events-none fixed bottom-[6.75rem] right-4 z-40 flex max-w-[17.5rem] justify-end"><Toast /></div>}
          <ConnectDialog />
          <PersonalDataDialog />
        </>
      )}
      </Tooltip.Provider>
    </MotionConfig>
  );
}
