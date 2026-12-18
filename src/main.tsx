import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// The loading screen in index.html stays up briefly so it reads as a title card, then fades.
const splash = document.getElementById('splash');
if (splash) {
  const hide = () => {
    splash.classList.add('gone');
    window.setTimeout(() => splash.remove(), 500);
  };
  const elapsed = performance.now();
  window.setTimeout(hide, Math.max(0, 1800 - elapsed));
  splash.addEventListener('pointerdown', hide, { once: true });
}
