import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import {
  PRODUCTION_DOMAIN,
  DEPRECATED_DOMAINS,
  getAppOrigin,
  getClientPortalLoginUrl,
  sanitizePortalUrl,
} from '@/lib/domainConfig';
import { POST as createAccessPost } from '@/app/api/client-portal/create-access/route';
import { ensureRegistryInitialized, registerClient, registerCompany } from '@/lib/invitationRegistry';
import { useRevRecoveryStore } from '@/stores/revrecoveryStore';

describe('Production Domain Update & Canonical URL Generation Suite', () => {
  const originalEnv = process.env.NEXT_PUBLIC_APP_URL;

  beforeEach(() => {
    ensureRegistryInitialized();
  });

  afterEach(() => {
    process.env.NEXT_PUBLIC_APP_URL = originalEnv;
  });

  it('1. Canonical Production Domain is configured to revrecovery-dashboard.vercel.app', () => {
    expect(PRODUCTION_DOMAIN).toBe('https://revrecovery-dashboard.vercel.app');
    expect(DEPRECATED_DOMAINS).toContain('worknest-seven-rosy.vercel.app');
  });

  it('2. getAppOrigin resolves to revrecovery-dashboard.vercel.app when deprecated domain is passed', () => {
    // When incoming request origin is the deprecated Vercel domain
    const legacyOrigin = 'https://worknest-seven-rosy.vercel.app';
    const resolved = getAppOrigin(legacyOrigin);
    expect(resolved).toBe('https://revrecovery-dashboard.vercel.app');
    expect(resolved).not.toContain('worknest-seven-rosy');
  });

  it('3. getClientPortalLoginUrl generates clean login links on the new domain', () => {
    const url = getClientPortalLoginUrl(
      'client.executive@acmeenterprise.com',
      'client-acme-123',
      'https://worknest-seven-rosy.vercel.app'
    );

    expect(url).toBe(
      'https://revrecovery-dashboard.vercel.app/client-portal/login?email=client.executive%40acmeenterprise.com&clientId=client-acme-123'
    );
    expect(url).not.toContain('worknest-seven-rosy');
  });

  it('4. sanitizePortalUrl strips out deprecated domain from any preexisting link strings', () => {
    const legacyUrl =
      'https://worknest-seven-rosy.vercel.app/client-portal/login?email=test%40company.com&clientId=client-99';
    const sanitized = sanitizePortalUrl(legacyUrl);

    expect(sanitized).toBe(
      'https://revrecovery-dashboard.vercel.app/client-portal/login?email=test%40company.com&clientId=client-99'
    );
    expect(sanitized).not.toContain('worknest-seven-rosy');
  });

  it('5. POST /api/client-portal/create-access generates portalUrl using new domain even if request originated on legacy domain', async () => {
    const store = useRevRecoveryStore.getState();
    const company = await store.addCompany({ name: 'Apex Innovations', industry: 'FinTech' });
    const client = await store.addClient({
      companyId: company.id,
      contactEmail: 'cto@apexinnovations.io',
      monthlyValue: 8000,
    });

    const req = new NextRequest('https://worknest-seven-rosy.vercel.app/api/client-portal/create-access', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'host': 'worknest-seven-rosy.vercel.app',
      },
      body: JSON.stringify({
        clientId: client.id,
        email: 'cto@apexinnovations.io',
        password: 'ApexSecurePass2026!',
        confirmPassword: 'ApexSecurePass2026!',
        client,
        company,
      }),
    });

    const res = await createAccessPost(req);
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data.success).toBe(true);
    expect(data.portalUrl).toBeDefined();
    expect(data.portalUrl).toContain('https://revrecovery-dashboard.vercel.app/client-portal/login');
    expect(data.portalUrl).not.toContain('worknest-seven-rosy');
    expect(data.portalUrl).toContain(encodeURIComponent('cto@apexinnovations.io'));
  });

  it('6. Store invite links generate using new domain or localhost', async () => {
    const store = useRevRecoveryStore.getState();
    const company = await store.addCompany({ name: 'Nexus Logistics' });
    const client = await store.addClient({ companyId: company.id, contactEmail: 'ops@nexuslogistics.com' });

    const inviteResult = await store.inviteClientPortalUser(client.id, {
      email: 'coordinator@nexuslogistics.com',
      name: 'Ops Coordinator',
      role: 'client_admin',
    });

    expect(inviteResult.inviteLink).toBeDefined();
    expect(inviteResult.inviteLink).not.toContain('worknest-seven-rosy');
    expect(inviteResult.inviteLink).toContain('/client-portal/login?email=coordinator%40nexuslogistics.com');
  });
});
