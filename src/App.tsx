import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { motion } from 'motion/react';
import { Component, lazy, memo, startTransition, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

// Home + Training ship in the first chunk; the rest load after the intro (smaller startup parse).
const loadNotes = () => import('./screens/Notes');
const loadResearch = () => import('./screens/Research');
const loadSettings = () => import('./screens/Settings');
const loadChat = () => import('./screens/Chat');
const loadProfile = () => import('./screens/Profile');
const loadClips = () => import('./screens/Clips');
const Notes = lazy(() => loadNotes().then((m) => ({ default: memo(m.Notes) })));
const Research = lazy(() => loadResearch().then((m) => ({ default: memo(m.Research) })));
const Settings = lazy(() => loadSettings().then((m) => ({ default: m.Settings })));
const Chat = lazy(() => loadChat().then((m) => ({ default: memo(m.Chat) })));
const Profile = lazy(() => loadProfile().then((m) => ({ default: memo(m.Profile) })));
const Clips = lazy(() => loadClips().then((m) => ({ default: memo(m.Clips) })));

/** One screen crashing never takes the others down; the user can retry in place. */
class TabBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(e: Error, info: { componentStack?: string | null }) { flush(); report('render', e, { componentStack: info.componentStack?.slice(0, 3000) }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="screen" style={{ display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <div>
          <div className="serif" style={{ fontSize: 24, fontWeight: 600 }}>Esta tela falhou.</div>
          <p className="footnote" style={{ maxWidth: 280, margin: '8px auto 16px' }}>Seus dados estão salvos. {this.state.error.message}</p>
          <button className="pill big on" onClick={() => this.setState({ error: null })}>Tentar de novo</button>
        </div>
      </div>
    );
  }
}
import { runFab, runFabSoon } from './components/Screen';
import { Intro } from './components/Intro';
import { TabBar, type TabId } from './components/TabBar';
import { UpdateCard } from './components/UpdateCard';
import { handleBack, OverlayProvider, useToast } from './glass/ui';
import { isNative } from './lib/native';
import { flush, useStore } from './lib/store';
import { Home as HomeScreen } from './screens/Home';
import { Training as TrainingScreen } from './screens/Training';
import { holdMoving, installPerfGovernor } from './lib/perf';
import { dailyBackup, installDurableStore } from './lib/persist';
import { installReminders } from './lib/reminders';
import { installKeyboard } from './lib/keyboard';
import { installDock } from './lib/dock';
import { report } from './lib/errors';
import { ErrorCenter } from './components/ErrorCenter';
import { addWater } from './screens/Home';
import { getState } from './lib/store';

// memo: switching tabs re-renders only the two panes whose `active` flips
const Home = memo(HomeScreen);
const Training = memo(TrainingScreen);
installPerfGovernor();
installKeyboard();
installDock();

const ORDER: TabId[] = ['home', 'treino', 'chat', 'clips', 'pesquisa', 'notas', 'perfil'];

/**
 * Everything the OS can send into the app: home-screen shortcuts / app812:// links, notification
 * taps and actions. Also starts the durable file store and the daily backup.
 */
function SystemBridge({ go }: { go: (t: TabId) => void }) {
  const toast = useToast();
  useEffect(() => {
    if (!isNative) return;
    const open = (url: string) => {
      const what = url.replace(/^app812:\/\/+/i, '').split(/[/?#]/)[0].toLowerCase();
      if (what === 'agua') {
        const ml = getState().settings.cupSize;
        addWater(ml); go('home'); toast(`+${ml} ml registrado`);
      } else if (what === 'treino') { go('treino'); runFabSoon('treino'); }
      else if (what === 'nota') { go('notas'); runFabSoon('notas'); }
      else if (what === 'pesquisa') go('pesquisa');
      else if (what === 'chat') go('chat');
    };
    CapApp.getLaunchUrl().then((r) => { if (r?.url) open(r.url); }).catch(() => {});
    const sub = CapApp.addListener('appUrlOpen', (e) => open(e.url));
    installReminders((t, msg) => { go(t); if (msg) toast(msg); });
    installDurableStore().then(() => dailyBackup()).catch(() => {});
    return () => { sub.then((h) => h.remove()).catch(() => {}); };
  }, [go, toast]);
  return null;
}

/** public chat in the background: realtime + @mention notifications; also app-wide "go to tab" events */
function SocialBridge({ go }: { go: (t: TabId) => void }) {
  const toast = useToast();
  useEffect(() => {
    const start = () => { import('./lib/socialBoot').then((m) => m.bootSocial(toast, () => go('chat'))).catch(() => {}); };
    const t = setTimeout(start, 1500);
    const onGo = (e: Event) => go((e as CustomEvent).detail as TabId);
    window.addEventListener('social:me', start);
    window.addEventListener('app:go', onGo);
    return () => { clearTimeout(t); window.removeEventListener('social:me', start); window.removeEventListener('app:go', onGo); };
  }, [go, toast]);
  return null;
}

/** A failed write (storage full, WebView quota) used to be visible only deep inside Ajustes. */
function SaveErrorWatch() {
  const toast = useToast();
  useEffect(() => {
    let last = 0;
    const on = (e: Event) => {
      if (Date.now() - last < 15000) return;
      last = Date.now();
      toast('Não consegui salvar: ' + String((e as CustomEvent).detail ?? 'armazenamento cheio') + '. Exporte um backup em Ajustes.');
    };
    window.addEventListener('store:save-error', on);
    return () => window.removeEventListener('store:save-error', on);
  }, [toast]);
  return null;
}

export default function App() {
  const glass = useStore((s) => s.settings.glass);
  const [tab, setTab] = useState<TabId>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [visited, setVisited] = useState<Set<TabId>>(() => new Set(['home']));
  const tabRef = useRef(tab);
  tabRef.current = tab;
  const prevIndex = useRef(0);
  const [intro, setIntro] = useState(true);
  const endIntro = useCallback(() => {
    setIntro(false);
    // warm the lazy screens once the first frame is settled
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300));
    idle(() => { loadChat(); loadProfile(); loadResearch(); loadNotes(); loadSettings(); loadClips(); setTimeout(() => import('./lib/clips').then((m) => m.prefetchFeed()).catch(() => {}), 6000); });
  }, []);

  const go = useCallback((t: TabId) => {
    if (t === tabRef.current) return;
    prevIndex.current = ORDER.indexOf(tabRef.current);
    holdMoving(300);
    // the tab bar already moved its lens; the pane swap renders without blocking the touch
    startTransition(() => {
      setVisited((v) => (v.has(t) ? v : new Set(v).add(t)));
      setTab(t);
    });
  }, []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const fab = useCallback(() => runFab(tabRef.current), []);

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

  // "Desfoque" setting: floating glass keeps its backdrop blur, or turns opaque
  useEffect(() => { document.documentElement.dataset.blur = glass === 'max' ? 'on' : 'off'; }, [glass]);

  const dir = ORDER.indexOf(tab) >= prevIndex.current ? 1 : -1;

  return (
    <OverlayProvider>
        <main style={{ position: 'fixed', inset: 0 }}>
          {ORDER.map((id) => {
            if (!visited.has(id)) return null;
            const on = id === tab;
            return (
              // Panes stay rendered (opacity 0, inert) instead of visibility:hidden: un-hiding forced a
              // style recalc + re-raster of the whole screen on every switch. Opacity/transform only → compositor.
              <motion.section
                key={id}
                aria-hidden={!on}
                inert={!on}
                initial={false}
                animate={on ? { opacity: 1, x: 0, scale: 1 } : { opacity: 0, x: -22 * dir, scale: 0.985 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                style={{ position: 'absolute', inset: 0, pointerEvents: on ? 'auto' : 'none', zIndex: on ? 2 : 1, willChange: 'transform, opacity', contain: 'strict' }}
              >
                <TabBoundary>
                  <Suspense fallback={null}>
                    {id === 'home' && <Home active={on} openSettings={openSettings} goTo={go} />}
                    {id === 'treino' && <Training active={on} />}
                    {id === 'chat' && <Chat active={on} />}
                    {id === 'perfil' && <Profile active={on} />}
                    {id === 'pesquisa' && <Research active={on} />}
                    {id === 'notas' && <Notes active={on} />}
                    {id === 'clips' && <Clips active={on} />}
                  </Suspense>
                </TabBoundary>
              </motion.section>
            );
          })}
        </main>
        {/* the chat draws its own header fade and keeps its composer above everything */}
        <div className="edge-top" style={{ opacity: tab === 'chat' || tab === 'clips' ? 0 : 1 }} />
        <div className="edge-bottom" style={{ opacity: tab === 'chat' || tab === 'clips' ? 0 : 1 }} />
        <TabBar tab={tab} onChange={go} onFab={fab} />
        <Suspense fallback={null}><Settings open={settingsOpen} onClose={closeSettings} /></Suspense>
        <UpdateCard />
        <SaveErrorWatch />
        <SystemBridge go={go} />
        <SocialBridge go={go} />
        <ErrorCenter />
        {intro && <Intro onDone={endIntro} />}
    </OverlayProvider>
  );
}
