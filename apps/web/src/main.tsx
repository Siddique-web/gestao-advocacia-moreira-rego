import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { isLocalDevHost, StoreProvider } from '@adv/shared';
import App from './App';
import { LanguageProvider } from './i18n';
import { store } from './provider';
import './styles.css';

if ('serviceWorker' in navigator) {
  const once = 'adv.sw.reload';
  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) { hadController = true; return; }
    if (sessionStorage.getItem(once) === '1') return;
    sessionStorage.setItem(once, '1');
    location.reload();
  });
  window.setTimeout(() => sessionStorage.removeItem(once), 4000);
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });
  });
}

if (location.protocol === 'http:' && !isLocalDevHost(location.hostname)) {
  location.replace(`https://${location.host}${location.pathname}${location.search}${location.hash}`);
} else createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StoreProvider store={store}>
      <LanguageProvider>
        <BrowserRouter basename={import.meta.env.BASE_URL}>
          <App />
        </BrowserRouter>
      </LanguageProvider>
    </StoreProvider>
  </React.StrictMode>,
);
