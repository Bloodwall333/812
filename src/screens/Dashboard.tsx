import {useOnline} from '../lib/useOnline';
import { motion } from 'motion/react';
import { ArrowUpRight } from '@phosphor-icons/react/ArrowUpRight';
import { FilmSlate } from '@phosphor-icons/react/FilmSlate';
import { ChatCircle } from '@phosphor-icons/react/ChatCircle';
import { User } from '@phosphor-icons/react/User';
import { Users } from '@phosphor-icons/react/Users';
import { useMemo } from 'react';
import { socialPreview } from '../components/Launcher';
import { Screen } from '../components/Screen';
import { DesignState } from '../components/DesignSystem';
import type { TabId } from '../components/TabBar';
import { spring } from '../glass/ui';
import { haptic } from '../lib/native';
import { unreadCount, useUx } from '../lib/ux';

/** Social space home: one look at clips, chat and the UX inbox, each a door into its screen. */
export function Dashboard({ active, goTo }: { active: boolean; goTo: (t: TabId) => void }) {
  const online=useOnline();
  const soc = useMemo(socialPreview, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  const ux = useUx((s) => s);
  const unread = unreadCount(ux);
  const go = (t: TabId) => { haptic.light(); goTo(t); };
  const tile = (i: number) => ({ initial: { opacity: 0, y: 18, scale: 0.97 }, animate: active ? { opacity: 1, y: 0, scale: 1 } : {}, transition: { ...spring, delay: 0.04 * i } });

  return (
    <Screen title="Social" active={active} glow="#7B61FF" subtitle="Clipes, chat e as suas conexões">
      {!online&&<DesignState kind="offline" description="As prévias locais permanecem disponíveis."/>}
      <div className="dash">
        <motion.button className="dash-tile dash-clips" {...tile(0)} whileTap={{ scale: 0.98 }} onClick={() => go('clips')}>
          <div className="dash-mosaic">{soc.thumbs.map((t, i) => <img key={i} src={t} alt="" decoding="async" />)}</div>
          <div className="dash-shade" />
          <div className="dash-cap"><FilmSlate size={18} /><b>Clipes</b><span>Vídeos longos · Brasil</span><ArrowUpRight size={18} className="dash-go" /></div>
        </motion.button>
        <motion.button className="dash-tile dash-chat" {...tile(1)} whileTap={{ scale: 0.98 }} onClick={() => go('chat')}>
          <div className="dash-cap"><ChatCircle size={18} /><b>Chat</b><ArrowUpRight size={18} className="dash-go" /></div>
          <div className="dash-lines" translate="no">
            {soc.msgs.length ? soc.msgs.map((m, i) => <p key={i}><b>{m.who}</b> {m.text}</p>) : <p className="dim">Entre na conversa pública.</p>}
          </div>
        </motion.button>
        <motion.button className="dash-tile dash-ux" {...tile(2)} whileTap={{ scale: 0.98 }} onClick={() => go('ux')}>
          <div className="dash-cap"><Users size={18} /><b>Conexões UX</b><ArrowUpRight size={18} className="dash-go" /></div>
          <span className="dash-num">{unread || ux.threads.length}</span>
          <span className="dim">{unread ? 'respostas novas' : ux.threads.length ? 'conversas' : 'Publique e receba respostas'}</span>
        </motion.button>
        <motion.button className="dash-tile dash-me" {...tile(3)} whileTap={{ scale: 0.98 }} onClick={() => go('perfil')}>
          <div className="dash-cap"><User size={18} /><b>Perfil</b><ArrowUpRight size={18} className="dash-go" /></div>
          <span className="dim">Seus posts e como você aparece no chat</span>
        </motion.button>
      </div>
    </Screen>
  );
}
export default Dashboard;
