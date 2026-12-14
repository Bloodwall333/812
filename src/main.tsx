import {startMonitor} from './lib/monitor';
import '@fontsource-variable/inter/opsz.css';
import '@fontsource-variable/source-serif-4';
import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'motion/react';
import { saveGlass, readGlass, installDesignVisibility } from './lib/design';
import App from './App';
import { flush, getState } from './lib/store';
import { installErrorCapture, report } from './lib/errors';
import { startTranslator } from './lib/i18n';
import { installHeal } from './lib/heal';
import { installActivity } from './lib/activity';

installErrorCapture();
startMonitor();
installHeal();
installActivity();
startTranslator();
saveGlass(readGlass(getState().settings.glass));
installDesignVisibility();
import './styles.css';
import './styles/perf.css';
import './styles/renaissance.css';
import './styles/design-system.css';

/** Last line of defence: a render crash shows a recovery screen instead of a black void. Data stays intact. */
class Boundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(e: Error, info: { componentStack?: string | null }) { flush(); report('render', e, { componentStack: info.componentStack?.slice(0, 3000), root: true }); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ padding: '80px 24px', textAlign: 'center' }}>
        <div className="serif" style={{ fontSize: 28, fontWeight: 600 }}>Algo quebrou.</div>
        <p className="footnote">Seus dados estão salvos. {this.state.error.message}</p>
        <button className="pill big on" onClick={() => location.reload()}>Recarregar</button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      <MotionConfig reducedMotion="user"><App /></MotionConfig>
    </Boundary>
  </StrictMode>,
);
