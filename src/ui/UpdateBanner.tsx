import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

/**
 * Registers the service worker and offers a reload when a new version of the
 * game has been deployed. Nothing is sent anywhere; the SW only caches the app.
 */
export function UpdateBanner() {
  const [update, setUpdate] = useState<null | (() => Promise<void>)>(null);
  const [offlineReady, setOfflineReady] = useState(false);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const updateSW = registerSW({
      onNeedRefresh: () => setUpdate(() => () => updateSW(true)),
      onOfflineReady: () => {
        setOfflineReady(true);
        window.setTimeout(() => setOfflineReady(false), 4000);
      },
    });
  }, []);

  if (update) {
    return (
      <div className="banner" role="status">
        A new version of Loco is ready. Your progress is saved.{' '}
        <button type="button" className="link" onClick={() => void update()}>Reload now</button>
      </div>
    );
  }
  if (offlineReady) return <div className="banner" role="status">Loco can now be played offline.</div>;
  return null;
}
