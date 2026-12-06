import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import BackendHealthGate from './components/BackendHealthGate.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { AuthProvider } from './hooks/useAuth.jsx';
import { I18nProvider } from './i18n/I18nProvider.jsx';
import { ThemeProvider } from './theme/ThemeProvider.jsx';
import './styles.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <BrowserRouter>
          <AuthProvider>
            <BackendHealthGate>
              <ErrorBoundary>
                <App />
              </ErrorBoundary>
            </BackendHealthGate>
          </AuthProvider>
        </BrowserRouter>
      </I18nProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
