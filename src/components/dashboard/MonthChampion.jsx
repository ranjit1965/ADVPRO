import { useEffect, useRef, useState } from 'react';
import { PartyPopper, X } from 'lucide-react';
import Button from '../ui/Button';
import Card from '../ui/Card';
import { getChampion, getChampionTemplate, saveChampionTemplate } from '../../services/api';

const COLORS = ['#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ec4899'];

/** Crackers: confetti bursts over the whole page for a few seconds. */
function Crackers({ onDone }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    const ctx = cv.getContext('2d');
    const fit = () => { cv.width = window.innerWidth; cv.height = window.innerHeight; };
    fit();
    window.addEventListener('resize', fit);
    const parts = [];
    const burst = (x, y) => {
      for (let i = 0; i < 70; i += 1) {
        const a = Math.random() * Math.PI * 2;
        const s = 2 + Math.random() * 6;
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 2, life: 80 + Math.random() * 40, c: COLORS[i % COLORS.length], r: 2 + Math.random() * 3 });
      }
    };
    let frame = 0;
    let raf;
    const tick = () => {
      frame += 1;
      if (frame % 25 === 1 && frame < 260) burst(Math.random() * cv.width, Math.random() * cv.height * 0.6);
      ctx.clearRect(0, 0, cv.width, cv.height);
      parts.forEach((p) => {
        p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.vx *= 0.99; p.life -= 1;
        ctx.globalAlpha = Math.max(0, p.life / 100);
        ctx.fillStyle = p.c;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
      });
      for (let i = parts.length - 1; i >= 0; i -= 1) if (parts[i].life <= 0) parts.splice(i, 1);
      if (frame < 320 || parts.length) raf = requestAnimationFrame(tick);
      else onDone?.();
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', fit); };
  }, [onDone]);
  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-[60]" aria-hidden />;
}

/** v84: shown on the dashboard of the faculty who first completed last month's full report (once per browser). */
export function MonthChampion({ user }) {
  const [info, setInfo] = useState(null);
  const [show, setShow] = useState(false);
  const [blast, setBlast] = useState(true);
  useEffect(() => {
    let live = true;
    getChampion().then((r) => {
      if (!live || !r?.isMe) return;
      let seen = false;
      try { seen = localStorage.getItem(`champ-${r.month}-${user.code}`) === '1'; } catch { /* ignore */ }
      if (!seen) { setInfo(r); setShow(true); }
    }).catch(() => {});
    return () => { live = false; };
  }, [user.code]);
  if (!show || !info) return null;
  const close = () => {
    try { localStorage.setItem(`champ-${info.month}-${user.code}`, '1'); } catch { /* ignore */ }
    setShow(false);
  };
  return (
    <>
      {blast && <Crackers onDone={() => setBlast(false)} />}
      <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/30 p-4" role="dialog" aria-modal="true">
        <div className="relative max-w-md rounded-2xl bg-white p-6 text-center shadow-pop">
          <button type="button" onClick={close} className="absolute right-3 top-3 text-ink-400 hover:text-ink-700" aria-label="Close"><X className="size-5" /></button>
          <PartyPopper className="mx-auto size-12 text-warning-600" aria-hidden />
          <p className="mt-3 text-[15px] leading-relaxed text-ink-800">{info.message}</p>
          <Button className="mt-5" onClick={close}>Thank you</Button>
        </div>
      </div>
    </>
  );
}

/** HR / Admin / Super Admin edit the message shown to the first finisher ({name} and {month} are filled in). */
export function ChampionTemplateEditor() {
  const [text, setText] = useState('');
  const [def, setDef] = useState('');
  const [msg, setMsg] = useState('');
  useEffect(() => { getChampionTemplate().then((r) => { setText(r.text); setDef(r.default); }).catch(() => {}); }, []);
  const save = async () => {
    try { await saveChampionTemplate(text); setMsg('Saved'); } catch (e) { setMsg(e.message || 'Could not save'); }
  };
  return (
    <Card className="mb-5 p-4">
      <p className="text-sm font-semibold text-ink-900">Message for the first faculty to complete the full month report</p>
      <p className="mt-1 text-xs text-ink-500">Shown with crackers on that faculty's dashboard. Use {'{name}'} and {'{month}'}.</p>
      <textarea className="mt-2 w-full rounded-lg border border-ink-200 p-2 text-sm" rows={3} maxLength={500} value={text} onChange={(e) => { setText(e.target.value); setMsg(''); }} />
      <div className="mt-2 flex items-center gap-2">
        <Button onClick={save}>Save message</Button>
        <Button variant="secondary" onClick={() => { setText(def); setMsg(''); }}>Default text</Button>
        {msg && <span className="text-xs text-ink-500">{msg}</span>}
      </div>
    </Card>
  );
}
