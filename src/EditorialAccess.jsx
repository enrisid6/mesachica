import React, {useEffect, useState} from 'react';
import {supabase} from './supabase';
import './editorial-access.css';

async function checked(request) {
  const {data,error} = await request;
  if (error) throw error;
  return data;
}

export default function EditorialAccess({session,onExit,onLogout,children}) {
  const [state,setState] = useState('loading');
  const [factors,setFactors] = useState([]);
  const [factorId,setFactorId] = useState('');
  const [qr,setQr] = useState('');
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [attempt,setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    async function check() {
      const member = await checked(supabase.from('editors').select('user_id')
        .eq('user_id',session.user.id).maybeSingle());
      if (!active) return;
      if (!member) return setState('reader');
      if (await checked(supabase.rpc('editorial_access'))) {
        if (active) { setQr(''); setState('ready'); }
        return;
      }
      const {totp} = await checked(supabase.auth.mfa.listFactors());
      if (!active) return;
      setFactors(totp);
      setFactorId(totp[0]?.id || '');
      setState(totp.length ? 'verify' : 'enroll');
    }
    check().catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  },[session.user.id,attempt]);

  async function enroll() {
    setBusy(true);
    setMessage('');
    try {
      const data = await checked(supabase.auth.mfa.enroll({
        factorType:'totp', issuer:'La Mesa Chica',
        friendlyName:'Redacción ' + crypto.randomUUID().slice(0,8)
      }));
      setQr(data.totp.qr_code);
      setFactorId(data.id);
      setState('verify');
    } catch {
      setMessage('No se pudo iniciar la vinculación. Volvé a ingresar y reintentá. Si persiste, consultá al administrador.');
    } finally { setBusy(false); }
  }

  async function verify(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get('totp')).trim();
    if (!/^[0-9]{6}$/.test(code) || !factorId || busy) return;
    setBusy(true);
    setMessage('');
    form.reset();
    try {
      await checked(supabase.auth.mfa.challengeAndVerify({factorId,code}));
      setQr('');
      if (!await checked(supabase.rpc('editorial_access'))) {
        setState('error');
        return;
      }
      setState('ready');
    } catch {
      setMessage('No se pudo verificar. Probá con el próximo código. Si ya vinculaste el dispositivo, volvé a ingresar.');
    } finally { setBusy(false); }
  }

  if (state==='ready') return children;
  return <main className="studio"><section className="studio-card lmc-factor">
    <span className="eyebrow red">LA MESA CHICA / REDACCIÓN</span>
    {state==='loading' && <p role="status">Comprobando permisos…</p>}
    {state==='reader' && <p>Esta cuenta de lector no tiene permisos de redacción.</p>}
    {state==='error' && <><p role="alert">No se pudo confirmar el acceso. Volvé a iniciar sesión si el problema continúa.</p>
      <button className="outline" onClick={()=>{setState('loading');setAttempt(n=>n+1)}}>Reintentar</button></>}
    {state==='enroll' && <><h1>Protegé tu cuenta</h1>
      <p>La redacción requiere verificación en dos pasos. Abrí Google Authenticator, Microsoft Authenticator u otra app de códigos en tu celular.</p>
      <p>Generá el QR en una pantalla privada. No lo compartas ni lo envíes al equipo. Si perdés el celular, necesitás recuperar el acceso con el responsable del proyecto.</p>
      <button className="primary" disabled={busy} onClick={enroll}>{busy?'Preparando…':'Vincular mi celular'}</button></>}
    {state==='verify' && <><h1>Verificá tu identidad</h1>
      {qr && <><p>Escaneá este QR con tu app de autenticación y escribí el código que aparece en el celular.</p>
        <img className="lmc-factor-qr" alt="QR privado para vincular tu autenticador" src={qr}/></>}
      {factors.length>1 && <label>Dispositivo<select value={factorId} onChange={e=>setFactorId(e.target.value)}>
        {factors.map((f,i)=><option key={f.id} value={f.id}>{f.friendly_name || 'Autenticador '+(i+1)}</option>)}
      </select></label>}
      <form onSubmit={verify}>
        <label>Código de la aplicación<input required autoFocus name="totp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000"/></label>
        <button className="primary" disabled={busy}>{busy?'Verificando…':'Verificar y entrar'}</button>
      </form></>}
    {message && <p role="alert">{message}</p>}
    <div className="studio-buttons"><button className="outline" disabled={busy} onClick={onExit}>Ver portada</button>
      <button className="outline" disabled={busy} onClick={onLogout}>Cerrar sesión</button></div>
  </section></main>;
}
