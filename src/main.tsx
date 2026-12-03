import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './style.css';
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    const swUrl = new URL('sw.js', document.baseURI);
    navigator.serviceWorker.register(swUrl, { scope: import.meta.env.BASE_URL, updateViaCache: 'none' })
      .then(registration => registration.update())
      .catch(error => console.error('PWA service worker registration failed:', error));
  });
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
