import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { motion } from 'motion/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { runFab } from './components/Screen';
import { Intro } from './components/Intro';
import { TabBar, type TabId } from './components/TabBar';
import { UpdateCard } from './components/UpdateCard';
import { GlassQualityContext } from './glass/LiquidGlass';
import { handleBack, OverlayProvider } from './glass/ui';
import { isNative } from './lib/native';
import { flush, useStore } from './lib/store';
import { Home } from './screens/Home';
import { Notes } from './screens/Notes';
import { Research } from './screens/Research';
import { Settings } from './screens/Settings';
import { Training } from './screens/Training';

const ORDER: TabId[] = ['home', 'treino', 'pesquisa', 'notas'];

export default function App() {
  const glass = useStore((s) => s.settings.glass);
  const [tab, setTab] = useState<TabId>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [visited, setVisited] = useState<Set<TabId>>(() => new Set(['home']));
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const prevIndex = useRef(0);
  const [intro, setIntro] = useState(true);
  const endIntro = useCallback(() => setIntro(false), []);

  const go = (t: TabId) => {
    prevIndex.current = ORDER.indexOf(tabRef.current);
    setVisited((v) => (v.has(t) ? v : new Set(v).add(t)));
    setTab(t);
  };

  useEffect(() => {
    if (!isNative) return;
    SplashScreen.hide({ fadeOutDuration: 120 }).catch(() => {});
    const subs = [
      CapApp.addListener('backButton', () => {
        if (handleBack()) return;
        if (tabRef.current !== 'home') { go('home'); return; }
        flush();
        CapApp.minimizeApp().catch(() => {});
      }),
      CapApp.addListener('pause', () => flush()),
    ];
    return () => { subs.forEach((p) => p.then((h) => h.remove()).catch(() => {})); };
  }, []);

  // repaint lenses of the screen that just became visible
  useEffect(() => {
    const t = setTimeout(() => window.dispatchEvent(new Event('glass:refresh')), 30);
    return () => clearTimeout(t);
  }, [tab]);

  const dir = ORDER.indexOf(tab) >= prevIndex.current ? 1 : -1;

  return (
    <GlassQualityContext.Provider value={glass}>
      <OverlayProvider>
        <main style={{ position: 'fixed', inset: 0 }}>
          {ORDER.map((id) => {
            if (!visited.has(id)) return null;
            const on = id === tab;
            const props = { active: on };
            return (
              <motion.section
                key={id}
                aria-hidden={!on}
                initial={false}
                animate={on
                  ? { opacity: 1, x: 0, visibility: 'visible' }
                  : { opacity: 0, x: -18 * dir, transitionEnd: { visibility: 'hidden' } }}
                transition={{ duration: 0.22, ease: [0.25, 0.8, 0.25, 1] }}
                style={{ position: 'absolute', inset: 0, pointerEvents: on ? 'auto' : 'none', zIndex: on ? 2 : 1, willChange: 'transform, opacity' }}
              >
                {id === 'home' && <Home {...props} openSettings={() => setSettingsOpen(true)} goTo={go} />}
                {id === 'treino' && <Training {...props} />}
                {id === 'pesquisa' && <Research {...props} />}
                {id === 'notas' && <Notes {...props} />}
              </motion.section>
            );
          })}
        </main>
        <div className="edge-top" />
        <div className="edge-bottom" />
        <TabBar tab={tab} onChange={go} onFab={() => runFab(tab)} />
        <Settings open={settingsOpen} onClose={() => setSettingsOpen(false)} />
        <UpdateCard />
        {intro && <Intro onDone={endIntro} />}
      </OverlayProvider>
    </GlassQualityContext.Provider>
  );
}
