import { useEffect, useState } from 'react';
import { sb } from '../lib/social';
import { startGoogle, leaveGoogle, hasGuestProfile } from '../lib/googleAccount';

export function GoogleAccount() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const {data} = sb.auth.onAuthStateChange((_, session) => {
      const user = session?.user;
      setEmail(user?.identities?.some(i => i.provider === 'google') ? user.email || 'Google' : '');
    });
    return () => data.subscription.unsubscribe();
  }, []);
  async function act() {
    setBusy(true);
    setMessage('');
    try {
      if (email) await leaveGoogle();
      else setMessage(await startGoogle(hasGuestProfile()) || '');
    } catch { setMessage('Não foi possível acessar a conta. Verifique sua conexão.'); }
    finally { setBusy(false); }
  }
  return <div className="group">
    <button className="row" disabled={busy} onClick={act}>
      <span className="grow"><div className="title" translate="no">{email || 'Entrar com Google'}</div>
        <div className="sub">{busy ? 'Aguarde…' : email ? 'Sair neste aparelho' : 'Opcional · seus arquivos continuam neste aparelho'}</div></span>
    </button>
    {message && <p role="status" style={{padding:'0 16px 14px'}}>{message}</p>}
  </div>;
}
