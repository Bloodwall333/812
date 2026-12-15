import {YouTubeBrowser} from './components/YouTubeBrowser';
import {YOUTUBE_INTEGRATION_ENABLED} from './lib/features';
import {cinemaAvailable,refreshFlags,useFlags} from './lib/flags';
import {retiredRoute,restoreTab} from './lib/retiredRoutes';
import { VersionNews } from './components/VersionNews';

import { DesignState, OfflineNotice } from './components/DesignSystem';
import { App as CapApp } from '@capacitor/app';
import { SplashScreen } from '@capacitor/splash-screen';
import { Component, lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

// Home + Training ship in the first chunk; the rest load after the intro (smaller startup parse).
const Universal=lazy(()=>import('./components/Universal'));
const ClassicKit=lazy(()=>loadVoid().then(m=>({default:m.Kit})));
const Dev=lazy(()=>import('./screens/Dev'));
const Cinema=lazy(()=>import('./screens/Cinema'));
const Intelligence = lazy(() => import('./screens/Intelligence'));
const loadNotes = () => import('./screens/Notes');
const loadResearch = () => import('./screens/Research');
const loadSettings = () => import('./screens/Settings');
const loadChat = () => import('./screens/Chat');
const loadProfile = () => import('./screens/Profile');
const Notes = lazy(() => loadNotes().then((m) => ({ default: memo(m.Notes) })));
const Research = lazy(() => loadResearch().then((m) => ({ default: memo(m.Research) })));
const Settings = lazy(() => loadSettings().then((m) => ({ default: m.Settings })));
const Chat = lazy(() => loadChat().then((m) => ({ default: memo(m.Chat) })));
const Profile = lazy(() => loadProfile().then((m) => ({ default: memo(m.Profile) })));
const loadDash = () => import('./screens/Dashboard');
const Dashboard = lazy(() => loadDash().then((m) => ({ default: memo(m.Dashboard) })));
const loadVoid = () => import('./screens/Void');
const Music = lazy(() => import('./screens/Music').then(m=>({default:memo(m.Music)})));
const MiniPlayer = lazy(() => import('./screens/Music').then(m=>({default:m.MiniPlayer})));
const Kit = lazy(() => import('./screens/KitV2').then((m) => ({ default: memo(m.default) })));
const Osint = lazy(() => import('./screens/Osint').then((m) => ({ default: memo(m.Osint) })));
const Files = lazy(() => loadVoid().then((m) => ({ default: memo(m.Files) })));
const Studio = lazy(() => loadVoid().then((m) => ({ default: memo(m.Studio) })));

/**
 * One screen crashing never takes the others down, and it heals by itself: the error is reported, a
 * calm placeholder shows for at most 1 s, then the subtree is remounted (up to 3 times, 200/500/1000 ms
 * backoff). Only if it keeps failing does the section offer "Recarregar seção" / "Restaurar dados".
 * Never a blank pane. Talks to lib/heal.ts through window events (heal:render/recovered/restore).
 */
type TabBoundaryState = { error: Error | null; tries: number; gen: number; gaveUp: boolean; confirm: boolean; note: string };
class TabBoundary extends Component<{ children: ReactNode }, TabBoundaryState> {
  state: TabBoundaryState = { error: null, tries: 0, gen: 0, gaveUp: false, confirm: false, note: '' };
  private incident: ReturnType<typeof report> = null;
  private retryTimer = 0;
  private healthyTimer = 0;
  static getDerivedStateFromError(error: Error) { return { error }; }
  /** dev-only fault injection (?heal-test=render), see lib/heal.ts */
  static Bomb = () => { if (import.meta.env.DEV) (window as unknown as { __healBomb?: () => void }).__healBomb?.(); return null; };
  componentDidCatch(e: Error, info: { componentStack?: string | null }) {
    window.clearTimeout(this.healthyTimer);
    try { flush(); } catch { /* storage full: the report still goes out */ }
    const r = report('render', e, { componentStack: info.componentStack?.slice(0, 3000), attempt: this.state.tries + 1 }, 'minor');
    this.incident ??= r;
    window.dispatchEvent(new CustomEvent('heal:render', { detail: e })); // a missing lazy chunk → one guarded reload
    if (this.state.tries >= 3) { this.setState({ gaveUp: true }); return; }
    this.arm();
  }
  /** schedule the next remount (also re-armed on mount: StrictMode unmounts/remounts once in dev) */
  private arm() {
    window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => { this.retryTimer = 0; this.setState((s) => ({ error: null, tries: s.tries + 1, gen: s.gen + 1 })); }, [200, 500, 1000][this.state.tries] ?? 1000);
  }
  componentDidMount() { if (this.state.error && !this.state.gaveUp && !this.retryTimer) this.arm(); }
  componentDidUpdate(_: unknown, prev: TabBoundaryState) {
    if (!prev.error || this.state.error) return;
    // back on screen: if it stays up, the incident counts as fixed and the retry budget refills
    window.clearTimeout(this.healthyTimer);
    this.healthyTimer = window.setTimeout(() => {
      if (this.state.error) return;
      window.dispatchEvent(new CustomEvent('heal:recovered', { detail: { incident: this.incident, tries: this.state.tries } }));
      this.incident = null;
      this.setState({ tries: 0, gaveUp: false, confirm: false, note: '' });
    }, 1500);
  }
  componentWillUnmount() { window.clearTimeout(this.retryTimer); window.clearTimeout(this.healthyTimer); this.retryTimer = 0; }
  private reloadSection = () => this.setState((s) => ({ error: null, tries: 0, gaveUp: false, confirm: false, note: '', gen: s.gen + 1 }));
  private restore = () => {
    if (!this.state.confirm) { this.setState({ confirm: true, note: 'Toque de novo para trocar os dados atuais pelo último backup diário.' }); return; }
    this.setState({ confirm: false, note: 'Restaurando…' });
    const done = (ok: boolean, msg: string) => { this.setState({ note: msg }); if (ok) this.reloadSection(); };
    window.dispatchEvent(new CustomEvent('heal:restore', { detail: { done } }));
  };
  render() {
    if (!this.state.error) {
      return (
        <Suspense key={this.state.gen} fallback={null}>
          {this.props.children}
          {import.meta.env.DEV && <TabBoundary.Bomb />}
        </Suspense>
      );
    }
    const card = { padding: '22px 22px 20px', borderRadius: 28, maxWidth: 320, margin: '0 auto', textAlign: 'center' as const };
    if (!this.state.gaveUp) {
      return (
        <div className="screen" style={{ display: 'grid', placeItems: 'center' }} role="status" aria-live="polite">
          <div className="glass" style={{ ...card, opacity: 0.85 }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Recuperando esta tela…</div>
            <p className="footnote" style={{ margin: '6px 0 0' }}>Seus dados estão salvos.</p>
          </div>
        </div>
      );
    }
    return (
      <div className="screen" style={{ display: 'grid', placeItems: 'center' }}>
        <div className="glass" style={card}>
          <div className="serif" style={{ fontSize: 22, fontWeight: 600 }}>Esta seção não abriu.</div>
          <p className="footnote" style={{ margin: '8px auto 16px' }}>Seus dados estão salvos. {this.state.error.message}</p>
          <div style={{ display: 'grid', gap: 8 }}>
            <button className="pill big on" onClick={this.reloadSection}>Recarregar seção</button>
            <button className={'pill big' + (this.state.confirm ? ' danger' : '')} onClick={this.restore}>Restaurar dados</button>
            <button className="pill" style={{ justifySelf: 'center', background: 'none' }} onClick={() => { try { flush(); } catch { /* ignore */ } location.reload(); }}>Reiniciar o app</button>
          </div>
          {this.state.note && <p className="footnote" role="status" style={{ margin: '12px 0 0' }}>{this.state.note}</p>}
        </div>
      </div>
    );
  }
}
import { runFab, runFabSoon } from './components/Screen';
import { Intro } from './components/Intro';
import { SPACES, spaceOf, TabBar, type Space, type TabId } from './components/TabBar';
import { Launcher, type LauncherSpace } from './components/Launcher';
import { trackNav } from './lib/activity';
import { UpdateCard } from './components/UpdateCard';
import { handleBack, OverlayProvider, useToast } from './glass/ui';
import { isNative } from './lib/native';
import { metric, square } from './lib/monitor';
import { flush } from './lib/store';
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

const ORDER: TabId[] = ['home', 'treino', 'pesquisa', 'notas', 'music', 'cinema', 'dash', 'chat', 'perfil', 'kit', 'osint', 'files', 'dev', 'studio'];

/**
 * Everything the OS can send into the app: home-screen shortcuts / app812:// links, notification
 * taps and actions. Also starts the durable file store and the daily backup.
 */
function SystemBridge({ go }: { go: (t: TabId) => void }) {
  const toast = useToast();
  useEffect(() => {
    const finish = (url: string) => {
      void import('./lib/googleAccount').then(m => m.finishGoogle(url))
        .then(msg => { if (msg) toast(msg); }).catch(() => toast('Falha ao entrar com Google.'));
    };
    if (!isNative) {
      if (/[?&](code|error)=/.test(location.search)) finish(location.href);
      return;
    }
    const open = (url: string) => {
      if (url.startsWith('app812://auth/google?')) return finish(url);
      const what = url.replace(/^app812:\/\/+/i, '').split(/[/?#]/)[0].toLowerCase();
      if (retiredRoute(what)) { go('home'); return; }
      if (what === 'agua') {
        const ml = getState().settings.cupSize;
        addWater(ml); go('home'); toast(`+${ml} ml registrado`);
      } else if (what === 'treino') { go('treino'); runFabSoon('treino'); }
      else if (what === 'nota') { go('notas'); runFabSoon('notas'); }
      else if (what === 'pesquisa') go('pesquisa');
      else if (what === 'chat') go('chat');
    };
    CapApp.getLaunchUrl().then((r) => { if (r?.url) open(r.url); }).catch(() => {});
    const musicFailed = () => toast('Não foi possível abrir Música. Tente novamente.');
    window.addEventListener('music:failed', musicFailed);
    const sub = CapApp.addListener('appUrlOpen', (e) => open(e.url));
    installReminders((t, msg) => { go(t); if (msg) toast(msg); });
    installDurableStore().then(() => dailyBackup()).catch(() => {});
    return () => { window.removeEventListener('music:failed', musicFailed); sub.then((h) => h.remove()).catch(() => {}); };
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
  const flags=useFlags();
  useEffect(()=>{
    if(!flags.calistenia)return;
    const warm=()=>{void import('./screens/Calistenia').catch(()=>{})};
    if(window.requestIdleCallback){
      const id=window.requestIdleCallback(warm,{timeout:4000});return()=>window.cancelIdleCallback(id);
    }
    const timer=setTimeout(warm,2500);return()=>clearTimeout(timer);
  },[flags.calistenia]);
  useEffect(()=>{void refreshFlags();window.addEventListener('online',refreshFlags);return()=>window.removeEventListener('online',refreshFlags)},[]);
  const [tab, setTab] = useState<TabId>('home');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [visited, setVisited] = useState<Set<TabId>>(() => new Set(['home']));
  const tabRef = useRef(tab);
  const launcherRef = useRef(true);
  const requested = useRef<TabId>('home');
  useLayoutEffect(() => { tabRef.current = tab; }, [tab]);
  const [intro, setIntro] = useState(true);
  // the stacked "recents" view the app opens on
  const [launcher, setLauncher] = useState(true);
  const [intelligence, setIntelligence] = useState(false);
  const intelligenceRef = useRef(false);
  intelligenceRef.current = intelligence;
  const lastIn = useRef<Record<Space, TabId>>({ casa: 'home', social: 'dash', void: 'kit' });
  const endIntro = useCallback(() => {
    setIntro(false);
    // warm the lazy screens once the first frame is settled
    const idle = (window as unknown as { requestIdleCallback?: (f: () => void) => void }).requestIdleCallback ?? ((f: () => void) => setTimeout(f, 300));
    const queue = [loadDash, loadChat, loadResearch, loadNotes, loadProfile, loadVoid];
    const warm = () => {
      const next = queue.shift();
      if (next) void next().catch(() => {}).finally(() => idle(warm));
    };
    idle(warm);
  }, []);

  const openingMusic = useRef(false);
  const go = useCallback((t: TabId) => {
    if(t==='cinema'&&!cinemaAvailable())t='dash';
    if (retiredRoute(t)) t=restoreTab(t,ORDER,'home');
    if (!ORDER.includes(t)) return;
    setIntelligence(false);
    // Keep the previous pane mounted while Square owns the Android activity.
    if (isNative && t === 'music') {
      if (openingMusic.current) return;
      openingMusic.current = true;
      metric('square', 100);
      void square.open().then(() => metric('square', 200)).catch(error => {
        metric('square', 500);
        report('native', error);
        window.dispatchEvent(new Event('music:failed'));
      }).finally(() => { openingMusic.current = false; });
      return;
    }
    lastIn.current[spaceOf(t)] = t;
    trackNav(t);
    if (requested.current === t && !launcherRef.current) return;
    requested.current = t;
    holdMoving(170);
    const swap = () => {
      setLauncher(false);
      setVisited((v) => {
        const retained = new Set<TabId>(v);
        for (const id of ['files', 'kit', 'perfil'] as const) retained.delete(id);
        retained.add(t);
        return retained;
      });
      setTab(t);
    };
    // Swap in the same commit as the tap. Each pane has its own Suspense boundary, so a lazy screen
    // on its first visit shows its loading state inside the selected pane instead of holding the
    // previous pane (a transition would wait for the chunk before selecting the destination).
    swap();
  }, []);
  useEffect(()=>{if(tab==='cinema'&&!flags.cinema)go('dash')},[tab,flags.cinema,go]);
  const openSpace = useCallback((s: Space) => go(lastIn.current[s] ?? SPACES.find((x) => x.id === s)!.root), [go]);
  const launchCard = useCallback((s: LauncherSpace) => { if (s === 'intelligence') setIntelligence(true); else openSpace(s); }, [openSpace]);
  const closeIntelligence = useCallback(() => setIntelligence(false), []);
  const showLauncher = useCallback(() => setLauncher(true), []);
  const openSettings = useCallback(() => setSettingsOpen(true), []);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);
  const fab = useCallback(() => runFab(tabRef.current), []);

  useEffect(() => {
    if (!isNative) return;
    SplashScreen.hide({ fadeOutDuration: 120 }).catch(() => {});
    const subs = [
      CapApp.addListener('backButton', () => {
        if (handleBack()) return;
        if (intelligenceRef.current) { setIntelligence(false); return; }
        if (launcherRef.current) { flush(); CapApp.minimizeApp().catch(() => {}); return; }
        // inside a space: back to its first screen, then out to the stacked spaces
        const root = SPACES.find((x) => x.id === spaceOf(tabRef.current))!.root;
        if (tabRef.current !== root) { go(root); return; }
        setLauncher(true);
        return;
      }),
      CapApp.addListener('pause', () => flush()),
    ];
    return () => { subs.forEach((p) => p.then((h) => h.remove()).catch(() => {})); };
  }, []);

  // GlassConfig owns the rendering preference; the legacy store value is used only for initial migration.

  launcherRef.current = launcher;

  return (
    <OverlayProvider>
        <main className="ds-main" inert={launcher} aria-hidden={launcher} style={{ position: 'fixed', inset: 0, visibility: launcher ? 'hidden' : 'visible' }}>
          <Suspense fallback={<DesignState kind="loading" />}>
          {ORDER.map((id) => {
            if (!visited.has(id)) return null;
            const on = id === tab && !launcher;
            return (
              <section key={id} aria-hidden={!on} inert={!on} className="app-pane" id={'pane-' + id}
                style={{ position: 'absolute', inset: 0, pointerEvents: on ? 'auto' : 'none', zIndex: on ? 2 : 1, contain: 'strict' }}
              >
                <TabBoundary>
                  <Suspense fallback={<DesignState kind="loading" />}>
                    {id === 'home' && <Home active={on} openSettings={openSettings} goTo={go} />}
                    {id === 'treino' && <Training active={on} />}
                    {id==='dev'&&flags.dev&&on&&<Dev/>}
                    {id==='cinema'&&flags.cinema&&<Cinema active={on}/>}
                    {!isNative && id === 'music' && <Music active={on} />}
                    {id === 'chat' && <Chat active={on} />}
                    {id === 'perfil' && <Profile active={on} />}
                    {id === 'pesquisa' && <Research active={on} />}
                    {id === 'notas' && <Notes active={on} />}
                    {id === 'dash' && <Dashboard active={on} goTo={go} />}
                    {id === 'kit' && (flags.kit_v2?<Kit active={on} />:<ClassicKit active={on}/> )}
                    {id === 'files' && <Files active={on} />}
                    {id === 'studio' && <Studio />}
                    {id === 'osint' && <Osint active={on} />}
                  </Suspense>
                </TabBoundary>
              </section>
            );
          })}
          </Suspense>
        </main>
        {/* the chat draws its own header fade and keeps its composer above everything */}
        <div className="edge-top" style={{ opacity: tab === 'chat' ? 0 : 1 }} />
        <div className="edge-bottom" style={{ opacity: tab === 'chat' ? 0 : 1 }} />
        {!launcher && !intelligence && <OfflineNotice />}
        {launcher && !intelligence && <Launcher onOpen={launchCard} go={go} />}
        {intelligence && <TabBoundary><Suspense fallback={<div className="r-loading" role="status">Carregando…</div>}><Intelligence onClose={closeIntelligence} /></Suspense></TabBoundary>}
        {!isNative && visited.has("music") && <Suspense fallback={null}><MiniPlayer hidden={launcher} space={spaceOf(tab)} tab={tab} /></Suspense>}
        <TabBar tab={tab} launcher={launcher} onChange={go} onSpace={openSpace} onFab={fab} onLauncher={showLauncher} />
        <Suspense fallback={null}><Settings open={settingsOpen} onClose={closeSettings} /></Suspense>
        <UpdateCard />
      <VersionNews />
        <SaveErrorWatch />
        <SystemBridge go={go} />
        <SocialBridge go={go} />
        {flags.busca_universal&&<Suspense fallback={null}><Universal go={go} settings={openSettings}/></Suspense>}
        <ErrorCenter />
        {YOUTUBE_INTEGRATION_ENABLED&&<YouTubeBrowser />}
        {intro && <Intro onDone={endIntro} />}
    </OverlayProvider>
  );
}
