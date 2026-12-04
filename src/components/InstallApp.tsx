// Botão "Descarregar aplicativo" (sempre visível até a app estar instalada).
import { useState } from 'react';
import { Download, Share, PlusSquare, Globe } from 'lucide-react';
import { useInstallApp } from '@/lib/pwa/install';
import { Modal, Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import { t } from '@/i18n/pt-MZ';

const I = t.install;

export function InstallAppButton({ variant = 'sidebar', className }: { variant?: 'sidebar' | 'compact' | 'block'; className?: string }) {
  const app = useInstallApp();
  const [help, setHelp] = useState(false);
  if (app.installed) return null;
  const go = async () => { const r = await app.install(); if (r === 'unavailable') setHelp(true); };
  const label = variant === 'compact' ? I.short : I.button;
  return (<>
    <button type="button" onClick={go} data-testid="instalar-app" aria-label={I.button}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        variant === 'sidebar' && 'w-full rounded-lg bg-primary px-3 py-2.5 text-[15px] text-white hover:bg-[#125BCB]',
        variant === 'compact' && 'rounded-full bg-primary-soft px-3 py-1.5 text-[13px] text-primary hover:bg-[#DCE8FC]',
        variant === 'block' && 'w-full rounded-xl border border-primary/30 bg-primary-soft px-4 py-3 text-[15px] text-primary hover:bg-[#DCE8FC]',
        className)}>
      <Download className={variant === 'compact' ? 'h-4 w-4' : 'h-5 w-5'} aria-hidden />{label}
    </button>
    <Modal open={help} onClose={() => setHelp(false)} title={I.button}>
      {app.ios ? (
        <ol className="space-y-3 text-[15px] text-navy">
          <li className="flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Share className="h-5 w-5" /></span>{I.ios1}</li>
          <li className="flex items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><PlusSquare className="h-5 w-5" /></span>{I.ios2}</li>
        </ol>
      ) : (
        <div className="flex gap-3 text-[15px] text-navy"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary"><Globe className="h-5 w-5" /></span><p>{I.other}</p></div>
      )}
      <p className="mt-4 text-sm text-muted">{I.why}</p>
      <Button className="mt-4 w-full" onClick={() => setHelp(false)}>{I.ok}</Button>
    </Modal>
  </>);
}
