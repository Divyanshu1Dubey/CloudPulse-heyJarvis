import { useEffect, useState } from 'react';
import { fetchSession } from '../api/client.js';
import LoginPage from './LoginPage.jsx';

export default function AuthGate({ children }) {
  const [status, setStatus] = useState('checking');
  const [loginConfigured, setLoginConfigured] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchSession()
      .then((session) => {
        if (cancelled) return;
        setLoginConfigured(session.loginConfigured !== false);
        setStatus(session.authenticated ? 'authenticated' : 'anonymous');
      })
      .catch(() => {
        if (cancelled) return;
        setStatus('anonymous');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (status === 'checking') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--cp-bg)] text-sm text-slate-500">
        Checking session...
      </div>
    );
  }

  if (status !== 'authenticated') {
    return (
      <LoginPage
        loginConfigured={loginConfigured}
        onSuccess={() => setStatus('authenticated')}
      />
    );
  }

  return children;
}
