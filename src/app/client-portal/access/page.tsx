'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';
import { useWorkspaceStore } from '@/stores/workspaceStore';
import { Loader2, AlertCircle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';

export default function ClientPortalAccessPage() {
  const router = useRouter();
  const { init: initRevRecovery, hydrateClientPortalSession } = useRevRecoveryStore();
  const { init: initWorkspace } = useWorkspaceStore();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const authenticateDirectLink = async () => {
      try {
        await Promise.all([initWorkspace(), initRevRecovery()]);

        if (typeof window === 'undefined') return;
        const params = new URLSearchParams(window.location.search);
        const token = params.get('token') || params.get('accessToken');

        if (!token) {
          if (active) {
            setError('Access Denied: No access token provided in URL.');
            setLoading(false);
          }
          return;
        }

        const res = await fetch('/api/client-portal/direct-access', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token }),
        });

        const data = await res.json();

        if (active) {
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
            router.replace('/client-portal/dashboard');
          } else {
            setError(data.error || 'Access Denied: Invalid private access link.');
            setLoading(false);
          }
        }
      } catch (err: any) {
        if (active) {
          setError(err.message || 'Connection error validating private access link.');
          setLoading(false);
        }
      }
    };

    authenticateDirectLink();

    return () => {
      active = false;
    };
  }, [router, initWorkspace, initRevRecovery, hydrateClientPortalSession]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen w-screen bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-6 h-6 animate-spin text-sky-500" />
          <span className="text-xs text-muted-foreground font-mono">
            Validating Private Access Link...
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center min-h-screen w-screen bg-background p-4">
      <div className="w-full max-w-md p-6 rounded-2xl bg-card border border-border shadow-lg space-y-4 text-center">
        <div className="w-12 h-12 rounded-full bg-rose-500/10 text-rose-500 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>
        <div className="space-y-1">
          <h2 className="text-base font-bold text-foreground">Access Link Notice</h2>
          <p className="text-xs text-muted-foreground">{error}</p>
        </div>
        <div className="pt-2">
          <Link
            href="/client-portal/login"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-muted hover:bg-muted/80 text-foreground text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Go to Portal Login</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
