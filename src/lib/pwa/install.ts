// "Descarregar aplicativo": instalação da PWA (painel e app do motorista).
// O Chrome/Edge (Android e computador) avisa com `beforeinstallprompt` quando a app pode ser instalada com um toque:
// guardamos o evento logo no arranque e o botão chama `prompt()` → janela nativa "Instalar".
// No iPhone/iPad não existe esse evento: o botão mostra como fazer (Partilhar → Adicionar ao ecrã principal).
// ⚠️ Não validado em telemóvel real (Android/iPhone): só testado com Chromium automático.
import { useEffect, useState } from 'react';

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
let deferred: BIPEvent | null = null;
let installedNow = false;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function initInstallPrompt() {
  if (typeof window === 'undefined') return;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as BIPEvent; emit(); });
  window.addEventListener('appinstalled', () => { deferred = null; installedNow = true; emit(); });
}

export const isStandalone = () => {
  try { return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true; } catch { return false; }
};
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function useInstallApp() {
  const [, force] = useState(0);
  useEffect(() => { const f = () => force((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return {
    canPrompt: !!deferred,
    installed: installedNow || isStandalone(),
    ios: isIOS(),
    // devolve true se a janela nativa foi mostrada (aceite ou não), false se este navegador não a oferece
    install: async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
      const ev = deferred; if (!ev) return 'unavailable';
      await ev.prompt();
      const { outcome } = await ev.userChoice;
      if (outcome === 'accepted') { deferred = null; installedNow = true; emit(); }
      return outcome;
    },
  };
}
