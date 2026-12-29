import '@fontsource-variable/vazirmatn';
import '@fontsource/bebas-neue';
import './styles/base.css';
import './styles/sections.css';
import './styles/booking.css';
import './styles/admin-content.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { asset } from './lib/asset';
import { initPlatform } from './lib/platform';

async function bootstrap(): Promise<void> {
  // Bale / Telegram mini-app SDKs are loaded async; wait at most 1.5s so a slow
  // or blocked third-party script never prevents the site from rendering.
  await initPlatform();
  const container = document.getElementById('root');
  if (!container) throw new Error('Root element #root was not found');
  createRoot(container).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );

  // PWA: offline shell + cached images, production builds only.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(asset('/sw.js')).catch(() => {
        // Offline support is optional; never break the app because of it.
      });
    });
  }
}

void bootstrap();
