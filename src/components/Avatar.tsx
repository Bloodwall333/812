import { User as UserRound } from '@phosphor-icons/react/User';
import { avatarUrl, userColor, type Profile } from '../lib/social';

/** round profile picture; initials on the user's accent when there is no photo */
export function Avatar({ p, size = 34, ring }: { p?: Profile | null; size?: number; ring?: boolean }) {
  const url = avatarUrl(p);
  const initial = (p?.nickname || p?.username || '').trim().charAt(0).toUpperCase();
  return (
    <span className={'avatar' + (ring ? ' ring' : '')}
      style={{ width: size, height: size, fontSize: size * 0.42, background: url ? '#1c1c1f' : `linear-gradient(150deg, ${p ? userColor(p.id) : '#555'}, #1c1c1f)` }}>
      {url ? <img src={url} alt="" loading="lazy" decoding="async" /> : initial || <UserRound size={size * 0.55} weight="regular" aria-hidden />}
    </span>
  );
}
