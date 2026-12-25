import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { useStore } from './store';
import { initPwa } from './pwa';

// diagnostic handle: lets the state be read (and the record be set turning without sound) from the browser console
(window as any).__hangok = useStore;

initPwa();
createRoot(document.getElementById('root')!).render(<App />);
