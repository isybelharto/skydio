import React from 'react';
import { createRoot } from 'react-dom/client';
import { Button } from './ui/button';

for (const host of document.querySelectorAll('[data-pm-action]')) {
  const label = host.textContent.trim();
  createRoot(host).render(<Button type="button" className="primary pm-action-button">{label}</Button>);
}
