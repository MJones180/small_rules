import { embedded } from './embed';

/** Keep a copy of the app in the browser, so it opens without a connection. Only the built site has the file this needs. */
export function workOffline(): void {
  if (embedded || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  addEventListener('load', () => void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}
