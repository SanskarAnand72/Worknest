'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';
import { ClientPortalView } from '@/components/revrecovery/ClientPortalView';
import { Loader2, AlertCircle } from 'lucide-react';
import Link from 'next/link';

type PortalPageState =
  | 'verifying_session'
  | 'ready'
  | 'access_denied'
  | 'quota_error';

export default function ClientPortalDashboardPage() {
  const router = useRouter();

  const {
    portalClientId,
    hydrateClientPortalSession,
    clearClientPortalSessionState,
  } = useRevRecoveryStore();

  const [pageState, setPageState] = useState<PortalPageState>('verifying_session');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const verifiedOnceRef = useRef(false);

  useEffect(() => {
    if (verifiedOnceRef.current) return;
    verifiedOnceRef.current = true;

    let mounted = true;

    const verifyServerSession = async () => {
      if (typeof window === 'undefined') return;

      // Separate direct-link handling cleanly from password-authenticated dashboard loading
      const params = new URLSearchParams(window.location.search);
      const token = params.get('token') || params.get('accessToken');
      if (token) {
        router.replace(`/client-portal/access?token=${encodeURIComponent(token)}`);
        return;
      }

      try {
        // Never trust localStorage or IndexedDB. Always resolve identity & metrics from verified server session.
        const res = await fetch('/api/client-portal/sync?force=true', {
          cache: 'no-store',
          credentials: 'include',
        });

        if (!mounted) return;

        if (res.status === 401) {
          clearClientPortalSessionState();
          router.replace('/client-portal/login');
          return;
        }

        if (res.status === 403 || res.status === 404) {
          const errData = await res.json().catch(() => ({}));
          clearClientPortalSessionState();
          setErrorMessage(
            errData.error ||
              'Access Denied: Your client portal session is revoked or inactive.'
          );
          setPageState('access_denied');
          return;
        }

        if (res.status === 429) {
          const errData = await res.json().catch(() => ({}));
          if (useRevRecoveryStore.getState().portalClientId) {
            setPageState('ready');
          } else {
            setErrorMessage(
              errData.error ||
                'Firebase database quota is temporarily exhausted. Please retry in a few minutes.'
            );
            setPageState('quota_error');
          }
          return;
        }

        const data = await res.json();
        if (!res.ok || !data.success || !data.clientId || !data.client) {
          clearClientPortalSessionState();
          router.replace('/client-portal/login');
          return;
        }

        hydrateClientPortalSession({
          clientId: data.clientId,
          user: data.user,
          client: data.client,
          company: data.company,
          isolated: true,
        });

        useRevRecoveryStore.setState({
          isInitialized: true,
          meetings: Array.isArray(data.meetings) ? data.meetings : [],
          leads: Array.isArray(data.leads) ? data.leads : [],
          activities: Array.isArray(data.activities) ? data.activities : [],
          emailOutreachRecords: Array.isArray(data.emailOutreachRecords)
            ? data.emailOutreachRecords
            : [],
        });

        setPageState('ready');
      } catch (err: any) {
        if (!mounted) return;
        console.error('Portal session verification error:', err);
        setErrorMessage(
          err?.message || 'Unable to verify your client portal session with the server.'
        );
        setPageState('access_denied');
      }
    };

    verifyServerSession();

    return () => {
      mounted = false;
    };
  }, [router, hydrateClientPortalSession, clearClientPortalSessionState]);

  if (pageState === 'verifying_session') {
    return (
      <div className="flex items-center justify-center h-screen w-screen bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
          <span className="text-xs text-muted-foreground font-mono">
            Verifying Client Portal Session...
          </span>
        </div>
      </div>
    );
  }

  if (pageState === 'access_denied' || pageState === 'quota_error') {
    return (
      <div className="flex items-center justify-center h-screen w-screen bg-background p-4">
        <div className="max-w-md w-full p-6 rounded-2xl bg-card border border-border shadow-lg text-center space-y-4">
          <div className="w-10 h-10 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5" />
          </div>
          <p className="font-semibold text-sm text-foreground">
            {pageState === 'quota_error' ? 'Temporary Service Limit' : 'Access Denied'}
          </p>
          <p className="text-xs text-muted-foreground">{errorMessage}</p>
          <div className="pt-2">
            <Link
              href="/client-portal/login"
              onClick={() => clearClientPortalSessionState()}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-foreground text-background text-xs font-semibold hover:opacity-90 transition-opacity"
            >
              Return to Client Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!portalClientId) {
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
