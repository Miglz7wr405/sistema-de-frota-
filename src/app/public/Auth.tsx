import { forwardRef, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, Truck } from 'lucide-react';
import { api, errorMessage } from '@/lib/api/client';
import { Button, Field, Input } from '@/components/ui';
import { t } from '@/i18n/pt-MZ';
import { isBi, normBi, toMzMobile } from '@/lib/format';
import { useMe } from '../session';

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <Link to="/" className="mb-6 flex items-center gap-2 text-xl font-bold"><span className="rounded-lg bg-primary p-1.5 text-white"><Truck className="h-5 w-5" /></span><span>insight<span className="text-primary">Frota</span></span></Link>
      <div className="card w-full max-w-md p-6"><h1 className="mb-5 text-2xl font-bold">{title}</h1>{children}</div>
    </div>
  );
}
const Err = ({ msg }: { msg: string | null }) => (msg ? <p role="alert" className="mb-3 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">{msg}</p> : null);

/** Número de telefone de Moçambique: prefixo fixo 🇲🇿 +258 e 9 algarismos com teclado numérico. */
const PhoneInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>((p, ref) => (
  <div className="flex items-stretch overflow-hidden rounded-lg border border-border bg-white focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20">
    <span className="flex items-center gap-1 border-r border-border bg-slate-50 px-3 text-sm font-medium text-navy" aria-hidden="true"><span>🇲🇿</span>+258</span>
    <input ref={ref} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="84 123 4567" maxLength={16}
      className="w-full min-w-0 px-3 py-2 text-base text-navy placeholder:text-muted focus:outline-none sm:text-sm" {...p} />
  </div>
));
/** Palavra-passe com botão mostrar/esconder. */
const PasswordInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>((p, ref) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input ref={ref} type={show ? 'text' : 'password'} className="pr-11" {...p} />
      <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? t.auth.hidePassword : t.auth.showPassword}
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-muted hover:text-navy">
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
});
const phoneField = z.string().refine((v) => !!toMzMobile(v), t.validation.mzPhone);
const biField = z.string().refine(isBi, t.validation.idNumber);

export function Login() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const [legacy, setLegacy] = useState(false); // contas antigas que só têm e-mail
  const f = useForm({ resolver: zodResolver(z.object({
    phone: legacy ? z.string().email(t.validation.email) : phoneField, password: z.string().min(1, t.common.required) })) });
  const submit = f.handleSubmit(async (v) => {
    setErr(null);
    try {
      await api('/api/auth/login', { body: { phone: legacy ? v.phone.trim() : toMzMobile(v.phone), password: v.password } });
      await qc.invalidateQueries(); nav(sp.get('next') ?? '/app/dashboard');
    } catch (e) { setErr(errorMessage(e)); }
  });
  const e = f.formState.errors;
  return (
    <Shell title={t.auth.loginTitle}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Err msg={err} />
        {legacy
          ? <Field label={t.auth.email} error={e.phone?.message as string}><Input key="email" type="email" autoComplete="email" {...f.register('phone')} /></Field>
          : <Field label={t.auth.phoneNumber} error={e.phone?.message as string}><PhoneInput key="tel" {...f.register('phone')} /></Field>}
        <Field label={t.auth.password} error={e.password?.message as string}><PasswordInput autoComplete="current-password" {...f.register('password')} /></Field>
        <Button type="submit" className="w-full" loading={f.formState.isSubmitting}>{t.auth.login}</Button>
      </form>
      <div className="mt-4 flex justify-between gap-3 text-sm"><Link className="text-primary" to="/forgot-password">{t.auth.forgot}</Link><Link className="text-primary" to="/register">{t.auth.register}</Link></div>
      <button type="button" className="mt-4 text-xs text-muted underline" onClick={() => { setLegacy((v) => !v); f.reset({ phone: '', password: f.getValues('password') }); }}>
        {legacy ? t.auth.usePhone : t.auth.legacyLogin}
      </button>
    </Shell>
  );
}

const RegSchema = z.object({
  fullName: z.string().trim().min(2, t.validation.name), phone: phoneField, password: z.string().min(8, t.validation.password), bi: biField,
});
export function Register() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const f = useForm<z.infer<typeof RegSchema>>({ resolver: zodResolver(RegSchema) });
  const submit = f.handleSubmit(async (v) => {
    setErr(null);
    try {
      await api('/api/auth/register', { body: { fullName: v.fullName.trim(), phone: toMzMobile(v.phone), password: v.password, bi: normBi(v.bi) } });
      await qc.invalidateQueries(); nav('/app/dashboard');
    } catch (e) { setErr(errorMessage(e)); }
  });
  const e = f.formState.errors;
  return (
    <Shell title={t.auth.registerTitle}>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Err msg={err} />
        <Field label={t.auth.fullName} error={e.fullName?.message}><Input autoComplete="name" {...f.register('fullName')} /></Field>
        <Field label={t.auth.phoneNumber} error={e.phone?.message}><PhoneInput {...f.register('phone')} /></Field>
        <Field label={t.auth.createPassword} hint={e.password ? undefined : t.auth.passwordHint} error={e.password?.message}><PasswordInput autoComplete="new-password" {...f.register('password')} /></Field>
        <Field label={t.auth.biNumber} hint={e.bi ? undefined : t.auth.biHint} error={e.bi?.message}><Input autoCapitalize="characters" autoComplete="off" placeholder="110100123456A" maxLength={16} className="uppercase" {...f.register('bi')} /></Field>
        <p className="text-xs text-muted">{t.legal.acceptRegister} <Link className="text-primary" to="/termos">{t.landing.terms}</Link>.</p>
        <Button type="submit" className="w-full" loading={f.formState.isSubmitting}>{t.auth.register}</Button>
      </form>
      <p className="mt-4 text-sm">{t.auth.haveAccount} <Link className="text-primary" to="/login">{t.auth.login}</Link></p>
    </Shell>
  );
}

const RecoverSchema = z.object({ phone: phoneField, bi: biField, password: z.string().min(8, t.validation.password) });
/** Esqueci-me da palavra-passe: telefone + BI da conta → nova palavra-passe e entra logo (ADR-032). */
export function Forgot() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const f = useForm<z.infer<typeof RecoverSchema>>({ resolver: zodResolver(RecoverSchema) });
  const submit = f.handleSubmit(async (v) => {
    setErr(null);
    try {
      await api('/api/auth/recover', { body: { phone: toMzMobile(v.phone), bi: normBi(v.bi), password: v.password } });
      await qc.invalidateQueries(); nav('/app/dashboard');
    } catch (e) { setErr(errorMessage(e)); }
  });
  const e = f.formState.errors;
  return (
    <Shell title={t.auth.recoverTitle}>
      <p className="mb-4 text-sm text-muted">{t.auth.recoverText}</p>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <Err msg={err} />
        <Field label={t.auth.phoneNumber} error={e.phone?.message}><PhoneInput {...f.register('phone')} /></Field>
        <Field label={t.auth.biNumber} hint={e.bi ? undefined : t.auth.biHint} error={e.bi?.message}><Input autoCapitalize="characters" autoComplete="off" placeholder="110100123456A" maxLength={16} className="uppercase" {...f.register('bi')} /></Field>
        <Field label={t.auth.newPassword} hint={e.password ? undefined : t.auth.passwordHint} error={e.password?.message}><PasswordInput autoComplete="new-password" {...f.register('password')} /></Field>
        <Button type="submit" className="w-full" loading={f.formState.isSubmitting}>{t.auth.recoverGo}</Button>
      </form>
      <p className="mt-4 text-sm"><Link to="/login" className="text-primary">{t.common.back}</Link></p>
    </Shell>
  );
}

export function Reset() {
  const token = location.hash.slice(1);
  const [state, setState] = useState<'form' | 'done' | 'error'>('form');
  const f = useForm({ resolver: zodResolver(z.object({ password: z.string().min(8, t.validation.password) })) });
  const submit = f.handleSubmit(async (v) => {
    try { await api('/api/auth/reset', { body: { token, password: v.password } }); setState('done'); } catch { setState('error'); }
  });
  return (
    <Shell title={t.auth.resetTitle}>
      {state === 'done' ? <p className="text-success-text">{t.auth.resetDone} <Link to="/login" className="text-primary">{t.auth.login}</Link></p>
        : state === 'error' ? <p className="text-danger">{t.auth.resetInvalid}</p>
        : <form onSubmit={submit} className="space-y-4"><Field label={t.auth.password} error={f.formState.errors.password?.message as string}><Input type="password" autoComplete="new-password" {...f.register('password')} /></Field><Button type="submit" className="w-full" loading={f.formState.isSubmitting}>{t.common.save}</Button></form>}
    </Shell>
  );
}

export function Invite() {
  const me = useMe();
  const nav = useNavigate();
  const qc = useQueryClient();
  const token = location.hash.slice(1);
  const [err, setErr] = useState<string | null>(null);
  const accept = async () => {
    try { await api('/api/invites/accept', { body: { token } }); await qc.invalidateQueries(); nav('/app/dashboard'); } catch { setErr(t.auth.inviteInvalid); }
  };
  return (
    <Shell title={t.auth.inviteTitle}>
      <Err msg={err} />
      {me.data?.user ? <Button className="w-full" onClick={accept}>{t.auth.inviteAccept}</Button>
        : <><p className="mb-4 text-muted">{t.auth.inviteNeedLogin}</p><div className="flex gap-2">
            <Link to={`/login?next=${encodeURIComponent('/invite' + location.hash)}`} className="flex-1"><Button className="w-full">{t.auth.login}</Button></Link>
            <Link to="/register" className="flex-1"><Button variant="secondary" className="w-full">{t.auth.register}</Button></Link></div></>}
    </Shell>
  );
}
