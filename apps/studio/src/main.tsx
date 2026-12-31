import React from 'react';
import { createRoot } from 'react-dom/client';
import '@gjs/styles/scss/main.scss';
import './styles/app.css';
import './styles/primitives.css';
import './styles/features.css';
import './styles/home.css';
import { App } from './App';

// StrictMode is intentionally off: GrapesJS is an imperative editor that owns
// DOM nodes inside our React tree, and double-invoked effects in development
// create and destroy a second editor. Everything else about the app is
// StrictMode-safe; revisit once the editor is wrapped in a stable boundary.
createRoot(document.getElementById('root')!).render(
  <React.Fragment>
    <App />
  </React.Fragment>,
);
