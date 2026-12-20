import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/device.css';
import App from './App';

const container = document.getElementById('app');
if (!container) {
  throw new Error('missing #app root element');
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
