import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import '@/styles.css';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { DriverApp } from './DriverApp';
import { initInstallPrompt } from '@/lib/pwa/install';

initInstallPrompt(); // "Descarregar aplicativo": guarda o pedido de instalação do navegador desde o arranque
registerSW({ immediate: true }); // service worker: app funciona sem rede depois da 1.ª abertura
createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><DriverApp /></ErrorBoundary></StrictMode>);
