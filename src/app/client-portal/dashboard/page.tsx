'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { ClientPortalView } from '@/components/revrecovery/ClientPortalView';
import { Loader2 } from 'lucide-react';

type PortalPageState =
  | 'auth_initializing'
  | 'auth_loading'
  | 'dashboard_loading'
  | 'ready'
  | 'access_denied';

export default function ClientPortalDashboardPage() {
  const router = useRouter();

  const {
    isInitialized: isRevInitialized,
    init: initRevRecovery,
    portalClientId,
    portalClientUser,
    setPortalClientUser,
    setIsClientPortalMode,
    hydrateClientPortalSession,
  } = useRevRecoveryStore();

  const {
    isInitialized: isWorkspaceInitialized,
    init: initWorkspace,
  } = useWorkspaceStore();

  const [pageState, setPageState] = useState<PortalPageState>('auth_initializing');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const sessionCheckDoneRef = useRef(false);

  // Phase 1: Initialize local workspace & database
  useEffect(() => {
    let mounted = true;
    const initialize = async () => {
      try {
        await Promise.all([initWorkspace(), initRevRecovery()]);
        if (mounted) {
          setPageState('auth_loading');
        }
      } catch (err) {
        console.warn('Dashboard initialization warning:', err);
        if (mounted) {
          setPageState('auth_loading');
        }
      }
    };
    initialize();
    return () => {
      mounted = false;
    };
  }, [initWorkspace, initRevRecovery]);

  // Phase 2: Verify authenticated session once stores are initialized
  useEffect(() => {
    if (pageState !== 'auth_loading' || !isRevInitialized || sessionCheckDoneRef.current) {
      return;
    }
    sessionCheckDoneRef.current = true;

    // Direct Access Link Token Evaluation
    const checkDirectLinkToken = async () => {
      if (typeof window === 'undefined') return false;
      const params = new URLSearchParams(window.location.search);
      const token = params.get('token') || params.get('accessToken');
      if (!token) return false;

      try {
        const res = await fetch('/api/client-portal/direct-access', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });
        const data = await res.json();
        if (data.success && data.clientId && data.client && data.company) {
          const sessionPayload = {
            clientId: data.clientId,
            client: data.client,
            company: data.company,
            user: data.user,
            timestamp: Date.now(),
          };
          localStorage.setItem('revrecovery_portal_session', JSON.stringify(sessionPayload));
          hydrateClientPortalSession(sessionPayload);
          // Clean URL query parameters to protect token from history or copy-paste leakage
          if (window.history && window.history.replaceState) {
            window.history.replaceState({}, '', window.location.pathname);
          }
          setPageState('ready');
          return true;
        } else {
          setPageState('access_denied');
          setErrorMessage(data.error || 'Access Denied: Invalid private access link.');
          return true;
        }
      } catch (err) {
        setPageState('access_denied');
        setErrorMessage('Connection error validating private access link. Please try again.');
        return true;
      }
    };

    checkDirectLinkToken().then((handled) => {
      if (handled) return;

      let restored = false;
      if (typeof window !== 'undefined') {
        try {
          const raw = localStorage.getItem('revrecovery_portal_session');
          if (raw) {
            const session = JSON.parse(raw);
            if (session?.clientId && session?.user) {
              if (session.user.status === 'revoked') {
                localStorage.removeItem('revrecovery_portal_session');
                setPageState('access_denied');
                setErrorMessage('Access Revoked: Portal access has been revoked by your account administrator.');
                setTimeout(() => router.push('/client-portal/login'), 2000);
                return;
              }
              hydrateClientPortalSession(session);
              restored = true;
              setPageState('ready');
              return;
            }
          }
        } catch (e) {
          console.warn('Notice reading local session:', e);
        }
      }

      if (portalClientId || portalClientUser) {
        if (portalClientUser?.status === 'revoked') {
          setPageState('access_denied');
          setErrorMessage('Access Revoked: Portal access has been revoked by your account administrator.');
          setTimeout(() => router.push('/client-portal/login'), 2000);
          return;
        }
        setPageState('ready');
      } else if (!restored) {
        router.push('/client-portal/login');
      }
    });
  }, [pageState, isRevInitialized, portalClientId, portalClientUser, router, hydrateClientPortalSession]);

  if (pageState === 'auth_initializing' || pageState === 'auth_loading' || !isRevInitialized || !isWorkspaceInitialized) {
    return (
      <div className="flex items-center justify-center h-screen w-screen bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
          <span className="text-xs text-muted-foreground font-mono">
            Loading Client Portal Dashboard...
          </span>
        </div>
      </div>
    );
  }

  if (pageState === 'access_denied') {
    return (
      <div className="flex items-center justify-center h-screen w-screen bg-background">
        <div className="max-w-md p-6 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-center space-y-2">
          <p className="font-semibold text-sm">{errorMessage || 'Access Denied'}</p>
          <p className="text-xs text-muted-foreground">Redirecting to login...</p>
        </div>
      </div>
    );
  }

  if (!portalClientId && !portalClientUser && typeof window !== 'undefined' && !localStorage.getItem('revrecovery_portal_session')) {
    return (
      <div className="flex items-center justify-center h-screen w-screen bg-background text-xs text-muted-foreground font-mono">
        Redirecting to client login...
      </div>
    );
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      <ClientPortalView />
    </div>
  );
}
