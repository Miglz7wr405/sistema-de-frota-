// "Ativar rastreio GPS" — checkout de uma viagem (ADR-028/030), um passo por ecrã: 1) pagar por M-Pesa / e-Mola → 2) fotografia do comprovativo
// (lida no telemóvel) → o servidor analisa (IA + valor, número, hora, código, imagem repetida) → aprovado / em análise / rejeitado com o motivo.
import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Camera, Check, ChevronDown, Copy, History, ImagePlus, Link2, Loader2, Phone, Satellite, ShieldCheck, Volume2, X } from 'lucide-react';
import { api, ApiError, errorMessage, fileToUpload } from '@/lib/api/client';
import { parseReceipt, receiptTooOld, mzPhone, type ReceiptFields } from '@/lib/billing/receipt';
import { dHash } from '@/lib/billing/imageHash';
import { t } from '@/i18n/pt-MZ';
import { formatMoney } from '@/lib/format';
import { Button } from '@/components/ui';

type Billing = { price: number; currency: string; freeTrips: number; freeLeft: number; blocked: boolean;
  mpesa: { number: string; name: string | null } | null; emola: { number: string; name: string | null } | null;
  payment: { id: string; status: 'pendente' | 'aprovado' | 'rejeitado' | 'anulado'; transaction_id: string; reason: string | null; auto: boolean } | null };
type Method = 'mpesa' | 'emola';
const C = t.checkout;
const fmtPhone = (n: string) => `${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}`;
const BRAND: Record<Method, { name: string; op: string; color: string; letter: string; ussd: string }> = {
  mpesa: { name: 'M-Pesa', op: 'Vodacom', color: '#E4002B', letter: 'M', ussd: '*150#' },
  emola: { name: 'e-Mola', op: 'Movitel', color: '#F37021', letter: 'e', ussd: '*898#' },
};
const INC_ICONS = [Satellite, Link2, Volume2, History];

async function readReceipt(file: File): Promise<string> {
  // OCR no próprio telemóvel (grátis): o motor e o português descarregam-se só aqui (~2 MB na 1.ª vez)
  // sem rede para o motor (ou falha): cai para o código escrito à mão, sem erro no ecrã
  const { createWorker } = await import('tesseract.js');
  const timeout = new Promise<never>((_, rej) => setTimeout(() => rej(new Error('ocr_tempo')), 45_000));
  const w = await Promise.race([createWorker('por', 1, { workerPath: '/ocr/worker.min.js', corePath: '/ocr/', errorHandler: () => {} }), timeout]);
  try { return (await Promise.race([w.recognize(file), timeout])).data.text; } finally { void w.terminate().catch(() => {}); }
}

export function Checkout({ tripId, trip, open, onClose, onPaid }: {
  tripId: string; trip?: { origin?: string; destination?: string; code?: string } | null; open: boolean; onClose: () => void; onPaid: () => void;
}) {
  const q = useQuery({ queryKey: ['billing', tripId], queryFn: () => api<Billing>(`/api/billing?trip=${tripId}`), enabled: open,
    refetchInterval: (qq) => (qq.state.data?.payment?.status === 'pendente' ? 5000 : false) });
  const b = q.data;
  const [method, setMethod] = useState<Method>('mpesa');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [fields, setFields] = useState<ReceiptFields | null>(null);
  const [ocrText, setOcrText] = useState<string | null>(null);
  const [ocrFailed, setOcrFailed] = useState(false);
  const [hash, setHash] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [payer, setPayer] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const paidOnce = useRef(false);
  const [view, setView] = useState<'pay' | 'proof'>('pay');

  useEffect(() => { if (b && !b.mpesa && b.emola) setMethod('emola'); }, [b?.mpesa, b?.emola]);
  // rejeitado → volta direto ao passo do comprovativo (com o motivo)
  useEffect(() => { if (b?.payment?.status === 'rejeitado') setView('proof'); }, [b?.payment?.status]);
  // aprovado → avisa quem abriu (que inicia a viagem)
  useEffect(() => {
    if (b?.payment?.status === 'aprovado' && !paidOnce.current) { paidOnce.current = true; setTimeout(onPaid, 1200); }
  }, [b?.payment?.status]);

  const acct = b ? (method === 'mpesa' ? b.mpesa : b.emola) : null;
  const pick = async (f: File | null) => {
    setFile(f); setFields(null); setOcrText(null); setOcrFailed(false); setErr(null);
    if (!f) { setPreview(null); return; }
    setPreview(URL.createObjectURL(f));
    void dHash(f).then(setHash);
    setReading(true);
    try {
      const txt = await readReceipt(f);
      const r = parseReceipt(txt);
      setOcrText(txt); setFields(r);
      if (r.transactionId) setCode(r.transactionId);
      if (r.method) setMethod(r.method);
      // número de quem pagou: o do comprovativo que não é o do insightFrota
      const ours = [b?.mpesa?.number, b?.emola?.number].map((x) => (x ? mzPhone(x) : null));
      const other = r.phones.find((p) => !ours.includes(p));
      if (other && !payer) setPayer(other);
    } catch { setOcrFailed(true); } finally { setReading(false); }
  };

  // verificações do que foi lido (só ajudam; a confirmação real é o SMS ou o proprietário)
  const checks = fields && b ? [
    { ok: !!fields.transactionId, label: fields.transactionId ? C.readCode(fields.transactionId) : C.noCode },
    { ok: fields.amount != null && Math.abs(fields.amount - b.price) < 0.01, label: fields.amount != null ? C.readAmount(formatMoney(fields.amount, b.currency)) : C.noAmount },
    ...(acct ? [{ ok: fields.phones.includes(mzPhone(acct.number) ?? ''), label: fields.phones.includes(mzPhone(acct.number) ?? '') ? C.readNumberOk : C.readNumberBad(fmtPhone(acct.number)) }] : []),
    { ok: receiptTooOld(fields.date) === false, label: fields.date ? (receiptTooOld(fields.date) ? C.tooOld(fields.date) : C.readDate(fields.date)) : C.noDate },
  ] : [];

  const submit = async () => {
    if (!file || !b) return;
    setBusy(true); setErr(null);
    try {
      const up = await api<{ id: string }>('/api/files', { body: { kind: 'receipt', ...(await fileToUpload(file)) } });
      const recipient = acct && fields?.phones.includes(mzPhone(acct.number) ?? '') ? acct.number : fields?.phones[0] ?? null;
      await api(`/api/trips/${tripId}/payments`, { body: { method, transaction_id: code, receipt_file_id: up.id, payer_phone: payer || null, image_hash: hash,
        ocr: fields ? { text: ocrText?.slice(0, 4000), amount: fields.amount, recipient, date: fields.date } : undefined } });
      await q.refetch();
    } catch (e) { setErr(e instanceof ApiError ? errorMessage(e) : t.errors.network); } finally { setBusy(false); }
  };

  const copy = async (n: string) => { try { await navigator.clipboard.writeText(n); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* */ } };
  const st = b?.payment?.status;

  // fechar com Esc; sem scroll da página por trás
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', k);
    const prev = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = prev; };
  }, [open]);
  if (!open) return null;

  const screen: 'loading' | 'blocked' | 'approved' | 'pending' | 'pay' | 'proof' =
    !b ? 'loading' : b.blocked ? 'blocked' : st === 'aprovado' ? 'approved' : st === 'pendente' ? 'pending' : st === 'anulado' ? 'blocked' : view;
  const step = screen === 'pay' ? 1 : screen === 'proof' ? 2 : 3;
  const canSubmit = !!file && !reading && code.replace(/[^A-Z0-9]/gi, '').length >= 6 && !!acct; // o que foi lido só avisa (o proprietário vê o risco)
  const allOk = checks.length > 0 && checks.every((c) => c.ok);
  const brand = BRAND[method];
  const price = b ? formatMoney(b.price, b.currency) : '';
  const photoInput = <input type="file" accept="image/*" className="sr-only" data-testid="checkout-foto" onChange={(e) => void pick(e.target.files?.[0] ?? null)} />;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={C.title}>
      <div className="ck-fade absolute inset-0 bg-navy/50 backdrop-blur-[3px]" onClick={onClose} aria-hidden="true" />
      <div className="ck-sheet relative flex max-h-[96dvh] min-h-[78dvh] w-full flex-col sm:min-h-0 overflow-hidden rounded-t-[28px] bg-white shadow-[0_24px_80px_rgba(16,36,61,0.30)] sm:max-w-[460px] sm:rounded-[28px]">
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-slate-200 sm:hidden" aria-hidden="true" />
        {/* cabeçalho mínimo + progresso */}
        <header className="px-5 pt-4 sm:px-6 sm:pt-5">
          <div className="flex items-center gap-3">
            {screen === 'proof' ? (
              <button type="button" onClick={() => setView('pay')} aria-label={C.back}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 transition-colors hover:bg-slate-200 hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                <ArrowLeft className="h-[18px] w-[18px]" /></button>
            ) : <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary-soft text-primary"><Satellite className="h-[18px] w-[18px]" /></span>}
            <div className="min-w-0 flex-1">
              <h2 className="text-[17px] font-bold leading-tight text-navy">{C.title}</h2>
              <p className="truncate text-[13px] text-muted">{trip?.origin && trip.destination ? `${trip.origin} → ${trip.destination}` : C.trip}{trip?.code ? ` · ${trip.code}` : ''}</p>
            </div>
            <button type="button" onClick={onClose} aria-label={t.common.close}
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-navy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <X className="h-[18px] w-[18px]" strokeWidth={1.75} /></button>
          </div>
          <ol className="mt-4 flex gap-1.5" aria-label={C.stepsLabel}>
            {C.steps.map((label, i) => {
              const n = i + 1; const done = n < step || screen === 'approved';
              return <li key={label} className="flex-1" aria-current={n === step ? 'step' : undefined}>
                <span className={`block h-1 rounded-full transition-colors duration-300 ${done || n === step ? 'bg-primary' : 'bg-slate-200'}`} />
                <span className="sr-only">{label}</span></li>;
            })}
          </ol>
        </header>

        <div className="flex-1 overflow-y-auto px-5 pb-5 pt-4 sm:px-6" data-testid="checkout">
          {screen === 'loading' && <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>}

          {screen === 'blocked' && <p role="alert" className="flex gap-2 rounded-2xl bg-danger-soft p-4 text-sm text-danger"><AlertCircle className="h-5 w-5 shrink-0" />{C.blocked}</p>}

          {screen === 'approved' && (
            <div className="ck-step py-10 text-center" data-testid="checkout-aprovado">
              <span className="ck-pop mx-auto grid h-20 w-20 place-items-center rounded-full bg-success text-white shadow-[0_12px_32px_rgba(22,163,106,0.35)]"><Check className="h-11 w-11" strokeWidth={2.5} /></span>
              <p className="mt-5 text-2xl font-bold text-navy">{C.approved}</p>
              <p className="mt-1 text-sm text-muted">{C.starting}</p>
            </div>
          )}

          {screen === 'pending' && (
            <div className="ck-step py-10 text-center" data-testid="checkout-pendente">
              <span className="relative mx-auto grid h-24 w-24 place-items-center">
                <span className="absolute inset-0 animate-ping rounded-full bg-primary/10" style={{ animationDuration: '2s' }} />
                <span className="absolute inset-2 animate-spin rounded-full border-[3px] border-primary/15 border-t-primary" style={{ animationDuration: '1.4s' }} />
                <Satellite className="h-9 w-9 text-primary" /></span>
              <p className="mt-5 text-2xl font-bold text-navy">{C.pendingTitle}</p>
              <p className="mx-auto mt-1.5 max-w-xs text-sm text-muted">{C.pendingHelp(b!.payment!.transaction_id)}</p>
            </div>
          )}

          {screen === 'pay' && b && (
            <div key="pay" className="ck-step space-y-5">
              {/* resumo: viagem, preço e o que inclui */}
              <section className="rounded-3xl border border-border bg-gradient-to-b from-primary-soft/70 to-white p-5">
                <div className="flex items-center gap-2 text-[13px] font-medium text-navy/80">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-success" /><span className="truncate">{trip?.origin ?? C.trip}</span>
                  <span className="h-px min-w-5 flex-1 border-t border-dashed border-slate-300" />
                  <span className="h-2 w-2 shrink-0 rounded-full bg-danger" /><span className="truncate">{trip?.destination ?? ''}</span>
                </div>
                <p className="mt-3 flex items-baseline gap-1.5 text-navy"><span className="text-[44px] font-extrabold leading-none tracking-tight">{new Intl.NumberFormat('pt-MZ').format(b.price)}</span>
                  <span className="text-lg font-bold text-navy/60">MT</span></p>
                <p className="mt-1 text-[13px] text-muted">{b.freeTrips > 0 ? C.freeUsed(b.freeTrips) : C.perTrip}</p>
                <ul className="mt-3.5 flex flex-wrap gap-1.5">
                  {C.includes.map((x, i) => { const Ic = INC_ICONS[i] ?? Check; return (
                    <li key={x} className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-navy ring-1 ring-border"><Ic className="h-3.5 w-3.5 text-primary" />{x}</li>); })}
                </ul>
              </section>

              {/* método */}
              <section>
                <h3 className="mb-2.5 text-sm font-semibold text-navy">{C.step1}</h3>
                <div className="grid grid-cols-2 gap-2.5">
                  {(['mpesa', 'emola'] as const).filter((m) => (m === 'mpesa' ? b.mpesa : b.emola)).map((m) => {
                    const on = method === m; const br = BRAND[m];
                    return (
                      <button key={m} type="button" onClick={() => setMethod(m)} aria-pressed={on}
                        className={`relative flex items-center gap-3 rounded-2xl border-2 p-3 text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${on ? 'shadow-sm' : 'border-border hover:border-slate-300'}`}
                        style={on ? { borderColor: br.color, background: `${br.color}0A` } : undefined}>
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-lg font-black text-white" style={{ background: br.color }}>{br.letter}</span>
                        <span className="min-w-0"><span className="block text-[15px] font-bold text-navy">{br.name}</span><span className="block text-xs text-muted">{br.op}</span></span>
                        {on && <span className="absolute right-2 top-2 grid h-5 w-5 place-items-center rounded-full text-white" style={{ background: br.color }}><Check className="h-3 w-3" strokeWidth={3} /></span>}
                      </button>);
                  })}
                </div>
              </section>

              {/* para onde transferir */}
              {acct ? (
                <section className="rounded-3xl border border-border p-4">
                  <p className="text-[13px] text-muted">{C.sendTo(price)}</p>
                  <p className="mt-0.5 font-mono text-[28px] font-bold tracking-[0.06em] text-navy">{fmtPhone(acct.number)}</p>
                  {acct.name && <p className="text-[13px] text-muted">{acct.name}</p>}
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-1">
                    <button type="button" onClick={() => copy(acct.number)}
                      className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition-colors ${copied ? 'bg-success-soft text-success-text' : 'bg-primary-soft text-primary hover:bg-[#DCE8FC]'}`}>
                      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}{copied ? C.copied : C.copy}</button>
                    {/* no telemóvel abre o marcador já com o código (⚠️ não testado em telemóvel real) */}
                    <a href={`tel:${encodeURIComponent(brand.ussd)}`} className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-slate-100 text-sm font-semibold text-navy transition-colors hover:bg-slate-200 sm:hidden">
                      <Phone className="h-4 w-4" />{C.dial(brand.ussd)}</a>
                  </div>
                  <details className="group mt-3 border-t border-border pt-3">
                    <summary className="flex cursor-pointer list-none items-center justify-between text-[13px] font-semibold text-navy [&::-webkit-details-marker]:hidden">
                      {C.howTitle}<ChevronDown className="h-4 w-4 text-muted transition-transform group-open:rotate-180" /></summary>
                    <ol className="mt-2 space-y-1.5 text-[13px] text-muted">
                      {(method === 'mpesa' ? C.howMpesa : C.howEmola).map((x, i) => <li key={x} className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-slate-100 text-[11px] font-bold text-navy">{i + 1}</span>{x}</li>)}
                    </ol>
                  </details>
                </section>
              ) : <p className="rounded-2xl bg-warning-soft p-4 text-sm text-warning">{C.noNumbers}</p>}
            </div>
          )}

          {screen === 'proof' && b && (
            <div key="proof" className="ck-step space-y-4">
              {st === 'rejeitado' && <p role="alert" className="flex gap-2 rounded-2xl bg-danger-soft p-4 text-sm text-danger"><AlertCircle className="h-5 w-5 shrink-0" />{C.rejected(b.payment!.reason ?? '')}</p>}
              <div>
                <h3 className="text-xl font-bold text-navy">{C.proofTitle}</h3>
                <p className="mt-0.5 text-sm text-muted">{C.proofText}</p>
              </div>

              {!preview ? (
                <label className="flex cursor-pointer flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-primary/30 bg-primary-soft/40 px-4 py-9 text-center transition-colors hover:border-primary hover:bg-primary-soft">
                  <span className="grid h-16 w-16 place-items-center rounded-2xl bg-primary text-white shadow-[0_8px_20px_rgba(23,105,232,0.3)]"><Camera className="h-8 w-8" /></span>
                  <span><span className="block text-base font-bold text-navy">{C.takePhoto2}</span>
                    <span className="mt-0.5 flex items-center justify-center gap-1 text-[13px] text-muted"><ImagePlus className="h-3.5 w-3.5" />{C.fromGallery}</span></span>
                  {photoInput}
                </label>
              ) : (
                <div className="flex gap-3.5 rounded-3xl border border-border p-3">
                  <div className={`h-32 w-24 shrink-0 overflow-hidden rounded-2xl ring-1 ring-border ${reading ? 'ck-scan' : ''}`}>
                    <img src={preview} alt="" className="h-full w-full object-cover" /></div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    {reading ? <p className="flex items-center gap-2 pt-1 text-sm font-medium text-navy"><Loader2 className="h-4 w-4 animate-spin text-primary" />{C.reading}</p>
                    : ocrFailed ? <p className="pt-1 text-sm text-muted">{C.ocrFailed}</p>
                    : allOk ? <div className="flex gap-2 pt-0.5"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-success text-white"><Check className="h-3.5 w-3.5" strokeWidth={3} /></span>
                        <span><span className="block text-sm font-bold text-success-text">{C.allGood}</span><span className="block text-xs text-muted">{C.allGoodSub}</span></span></div>
                    : <div className="pt-0.5">
                        <div className="flex gap-2"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-warning-soft text-warning"><AlertCircle className="h-3.5 w-3.5" /></span>
                          <span><span className="block text-sm font-bold text-navy">{C.someMissing}</span><span className="block text-xs text-muted">{C.someMissingSub}</span></span></div>
                        <details className="group mt-1.5 pl-8">
                          <summary className="flex cursor-pointer list-none items-center gap-1 text-xs font-semibold text-primary [&::-webkit-details-marker]:hidden">{C.details}<ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" /></summary>
                          <ul className="mt-1.5 space-y-1">{checks.map((c) => (
                            <li key={c.label} className={`flex items-center gap-1.5 text-xs ${c.ok ? 'text-success-text' : 'text-warning'}`}>
                              {c.ok ? <Check className="h-3 w-3 shrink-0" strokeWidth={3} /> : <AlertCircle className="h-3 w-3 shrink-0" />}<span className="truncate">{c.label}</span></li>))}</ul>
                        </details>
                      </div>}
                    <label className="mt-auto inline-flex cursor-pointer items-center gap-1.5 pt-2 text-sm font-semibold text-primary">
                      <Camera className="h-4 w-4" />{C.changePhoto}{photoInput}</label>
                  </div>
                </div>
              )}

              {file && !reading && (
                <div className="space-y-3">
                  <label className="block">
                    <span className="mb-1 flex items-center justify-between text-sm font-medium text-navy">{C.codeLabel}
                      {fields?.transactionId && code === fields.transactionId && <span className="inline-flex items-center gap-1 text-xs font-medium text-success-text"><Check className="h-3 w-3" strokeWidth={3} />{C.readFromReceipt}</span>}</span>
                    <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="DK45H7GT2P" data-testid="checkout-codigo"
                      className="input h-12 rounded-xl font-mono text-base uppercase tracking-wider" autoCapitalize="characters" />
                    <span className="mt-1 block text-xs text-muted">{C.codeHelp}</span>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-navy">{C.payerLabel} <span className="font-normal text-muted">({C.optional})</span></span>
                    <input value={payer} onChange={(e) => setPayer(e.target.value)} type="tel" inputMode="tel" placeholder="84 123 4567" className="input h-12 rounded-xl text-base" data-testid="checkout-pagador" />
                  </label>
                </div>
              )}
              {err && <p role="alert" className="flex gap-2 rounded-2xl bg-danger-soft p-4 text-sm text-danger"><AlertCircle className="h-5 w-5 shrink-0" />{err}</p>}
            </div>
          )}
        </div>

        {/* rodapé fixo: um só botão grande por passo */}
        {(screen === 'pay' || screen === 'proof' || screen === 'pending') && (
          <footer className="border-t border-border bg-white px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-5">
            {screen === 'pay' ? (<>
              <Button size="lg" className="h-14 w-full rounded-2xl text-base font-semibold shadow-[0_8px_20px_rgba(23,105,232,0.28)]" disabled={!acct} onClick={() => setView('proof')}>
                {C.paid}<ArrowRight className="h-5 w-5" /></Button>
              <p className="mt-2 text-center text-xs text-muted">{C.paidHint}</p>
            </>) : screen === 'proof' ? (<>
              <Button size="lg" className="h-14 w-full rounded-2xl text-base font-semibold shadow-[0_8px_20px_rgba(23,105,232,0.28)]" disabled={!canSubmit} loading={busy} onClick={submit}>
                {!busy && <ShieldCheck className="h-5 w-5" />}{C.submit(price)}</Button>
              <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-xs text-muted" data-testid={busy ? 'checkout-a-analisar' : undefined}>
                {busy ? C.analysing : <><ShieldCheck className="h-3.5 w-3.5 shrink-0" />{C.trust}</>}</p>
            </>) : (
              <Button size="lg" variant="secondary" className="h-14 w-full rounded-2xl text-base font-semibold" onClick={onClose}>{C.closeNow}</Button>
            )}
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
