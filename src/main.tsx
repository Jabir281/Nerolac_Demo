import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import './styles.css';

const root = createRoot(document.getElementById('root')!);

if (window.location.pathname === '/') {
  document.title = 'Nerolac Colour Studio';
  document.querySelector('meta[name="description"]')?.setAttribute(
    'content',
    'Explore Nerolac colours and see how a change of shade can change the way home feels.',
  );
  void import('./Homepage').then(({ Homepage }) => {
    root.render(<React.StrictMode><Homepage /></React.StrictMode>);
  });
} else if (window.location.pathname.replace(/\/$/, '') === '/explore-color') {
  document.title = 'Explore Color | Nerolac Colour Studio';
  document.querySelector('meta[name="description"]')?.setAttribute(
    'content',
    'Explore verified Nerolac shades and curated colour combinations in painted interiors.',
  );
  void import('./ExploreColor').then(({ ExploreColor }) => {
    root.render(<React.StrictMode><ExploreColor /></React.StrictMode>);
  });
} else {
  void import('./App').then(({ App }) => {
    root.render(<React.StrictMode><App /></React.StrictMode>);
  });
}
