import { motion } from 'motion/react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/* Floating "+" accessory next to the tab bar calls the action registered by the active screen. */
const fabActions = new Map<string, () => void>();
export function useFab(tab: string, fn: () => void) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const h = () => ref.current();
    fabActions.set(tab, h);
    return () => { if (fabActions.get(tab) === h) fabActions.delete(tab); };
  }, [tab]);
}
export const runFab = (tab: string) => { const f = fabActions.get(tab); f?.(); return !!f; };
/** Runs the FAB of a tab that may still be mounting (deep links, shortcuts). */
export function runFabSoon(tab: string, tries = 8) {
  if (runFab(tab) || tries <= 0) return;
  setTimeout(() => runFabSoon(tab, tries - 1), 150);
}

/** iOS-style screen: large serif title that hands over to a centered inline title on scroll. */
export function Screen({ title, subtitle, right, active, children, glow }: {
  title: ReactNode; subtitle?: ReactNode; right?: ReactNode; active: boolean; children: ReactNode; glow?: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const titleRef=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const el=titleRef.current;if(!active||!el)return;
    const measure=()=>document.documentElement.style.setProperty('--header-h',el.offsetHeight+'px');
    const observer=new ResizeObserver(measure);observer.observe(el);measure();
    return()=>observer.disconnect();
  },[active]);
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  return (
    <>
    {glow && <div className="glow-layer" aria-hidden style={{ background: `radial-gradient(75% 30% at 50% 0%, ${glow}50 0%, ${glow}1c 50%, transparent 100%), radial-gradient(60% 26% at 0% 64%, ${glow}16, transparent 100%), radial-gradient(55% 24% at 100% 96%, ${glow}12, transparent 100%)` }} />}
    <div
      className="screen"
      onScroll={(e) => {
        const el = e.currentTarget;
        cancelAnimationFrame(raf.current);
        raf.current = requestAnimationFrame(() => setCollapsed(el.scrollTop > 64));
      }}
    >
      <header className="renaissance-header">
        <motion.h1 className="large-title" animate={{ opacity: collapsed ? 0 : 1 }} transition={{ duration: 0.18 }}>{title}</motion.h1>
        {right && <div className="r-header-actions">{right}</div>}
      </header>
      {subtitle && <div className="subtitle renaissance-subtitle">{subtitle}</div>}
      {children}
      {active && createPortal(
        <motion.div ref={titleRef} className="inline-title" initial={false} animate={{ opacity: collapsed ? 1 : 0, y: collapsed ? 0 : 6 }} transition={{ duration: 0.2 }}>
          {title}
        </motion.div>,
        document.body,
      )}
    </div>
    </>
  );
}
