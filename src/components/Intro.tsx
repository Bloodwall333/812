import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import logo from '../assets/logo.webp';

/** Continues the native round splash: same mark, same spot, then an ambient bloom and a dissolve into the app. */
export function Intro({ onDone }: { onDone: () => void }) {
  const [out, setOut] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setOut(true), 420);
    const d = setTimeout(onDone, 950);
    return () => { clearTimeout(t); clearTimeout(d); };
  }, [onDone]);
  return (
    <motion.div aria-hidden initial={{ opacity: 1 }} animate={{ opacity: out ? 0 : 1 }} transition={{ duration: 0.5, ease: [0.4, 0, 0.2, 1] }}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: '#000', display: 'grid', placeItems: 'center', pointerEvents: 'none', overflow: 'hidden', contain: 'strict' }}>
      <motion.div initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: out ? 1.25 : 1 }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }}
        style={{ position: 'absolute', width: '120vmin', height: '120vmin', borderRadius: '50%',
          background: 'radial-gradient(closest-side, rgba(255,255,255,.12), rgba(120,140,255,.05) 55%, transparent 100%)' }} />
      <motion.div initial={{ scale: 1 }} animate={out ? { scale: 0.82, opacity: 0, filter: 'blur(6px)' } : { scale: 1.035 }}
        transition={out ? { duration: 0.45, ease: [0.4, 0, 1, 1] } : { duration: 0.5, ease: 'easeOut' }}
        style={{ width: 168, height: 168, borderRadius: '50%', position: 'relative',
          boxShadow: '0 0 0 14px rgba(255,255,255,.035), 0 0 60px 10px rgba(255,255,255,.08), 0 20px 60px rgba(0,0,0,.8)' }}>
        <img src={logo} alt="" style={{ width: '100%', height: '100%', borderRadius: '50%', display: 'block' }} />
        <span style={{ position: 'absolute', inset: 0, borderRadius: '50%',
          background: 'radial-gradient(70% 34% at 50% 12%, rgba(255,255,255,.24), transparent 70%), radial-gradient(circle at 50% 40%, transparent 68%, rgba(0,0,0,.45))' }} />
      </motion.div>
    </motion.div>
  );
}
