import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<App />);

// Register the Pyodide offline cache Service Worker after first paint so it
// never blocks the initial render. Cache Storage is optional; failures (e.g.
// unsupported browsers or private mode) are logged quietly and Python falls
// back to CDN / local tracer exactly as before.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/pyodide-sw.js').catch((err) => {
      console.warn('Pyodide offline cache Service Worker registration skipped:', err);
    });
  });
}
