import './fonts/huninn.css';
import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { applyTheme } from './lib/store.svelte.js';

applyTheme();
if (typeof matchMedia !== 'undefined') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
mount(App, { target: document.getElementById('app') });
window.__hkBooted = true;

if ('serviceWorker' in navigator && location.protocol === 'https:' && !/[?&]nosw\b/.test(location.search)) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {}));
}
