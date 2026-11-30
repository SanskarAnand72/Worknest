import { describe, it, expect, beforeEach } from 'vitest';
import { POST as createAccessHandler } from '@/app/api/client-portal/create-access/route';
import { POST as authHandler } from '@/app/api/client-portal/auth/route';
import { POST as resetPasswordHandler } from '@/app/api/client-portal/reset-password/route';
import { POST as syncHandler, GET as getSyncHandler } from '@/app/api/client-portal/sync/route';
import {
  ensureRegistryInitialized,
  registerClient,
  hashPortalPassword,
  hasRegisteredCredentialHash,
} from '@/lib/invitationRegistry';
import { Client, Company } from '@/types/revrecovery';

describe('Simplified Client Portal Access System (Request #10)', () => {
  const mockCompanyA: Company = {
    id: 'comp-alpha-simplified',
    name: 'Alpha Systems Inc',
    domain: 'alphasystems.io',
    industry: 'Enterprise Software',
    employeeCount: 250,
    annualRevenue: 50000000,
    status: 'Customer',
    clientTier: 'Enterprise',
    primaryLocation: 'New York, NY',
    targetPersona: 'VP Engineering',
    idealCustomerProfile: 'Enterprise SaaS',
    tags: ['SaaS', 'Cloud'],
    lastContactDate: '2026-11-20',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  } as any;

  const mockClientA: Client = {
    id: 'client-alpha-simplified',
    companyId: mockCompanyA.id,
    contactEmail: 'founder@alphasystems.io',
    servicesPurchased: ['Outreach Automation', 'Meeting Management'],
    commercialTerms: 'Annual Net 30',
    contractStatus: 'Active',
    portalAccessStatus: 'Not Invited',
    monthlyValue: 8000,
    startDate: '2026-01-01',
    renewalDate: '2027-01-01',
    accountOwner: 'Sarah Jenkins',
    currentObjectives: 'Scale B2B outreach',
    successMetrics: '20 qualified calls/month',
    onboardingChecklist: [],
    discoveryQuestionnaire: {
      targetMarket: 'Enterprise B2B',
      idealCustomerProfile: 'VP Eng',
      targetGeographies: 'US',
      dealSizeAverage: '$50k',
      currentSalesProcess: 'Outbound',
      monthlyMeetingGoal: '20 calls',
      monthlyBudget: '$8k',
      constraintsAndRequirements: 'SOC2',
    },
    operationalMetrics: {
      reportingPeriod: 'November 2026',
      campaignStatus: 'Active',
      targetAccounts: 500,
      contactsReached: 450,
      totalReplies: 75,
      positiveReplies: 28,
      qualifiedProspects: 18,
      meetingsBooked: 12,
      meetingsCompleted: 10,
      dealsClosed: 3,
      revenueGenerated: 75000,
    },
    notes: 'Key client',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  const mockCompanyB: Company = {
    id: 'comp-beta-simplified',
    name: 'Beta Global Tech',
    domain: 'betaglobal.ai',
    industry: 'AI Healthcare',
    employeeCount: 120,
    annualRevenue: 20000000,
    status: 'Customer',
    clientTier: 'Growth',
    primaryLocation: 'San Francisco, CA',
    targetPersona: 'Chief Medical Officer',
    idealCustomerProfile: 'Health Systems',
    tags: ['AI', 'Health'],
    lastContactDate: '2026-11-25',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  } as any;

  const mockClientB: Client = {
    id: 'client-beta-simplified',
    companyId: mockCompanyB.id,
    contactEmail: 'director@betaglobal.ai',
    servicesPurchased: ['Outbound Pipeline'],
    commercialTerms: 'Monthly Recurring',
    contractStatus: 'Active',
    portalAccessStatus: 'Not Invited',
    monthlyValue: 6000,
    startDate: '2026-02-01',
    renewalDate: '2027-02-01',
    accountOwner: 'Michael Scott',
    currentObjectives: 'Scale healthcare pipeline',
    successMetrics: '15 qualified calls/month',
    onboardingChecklist: [],
    discoveryQuestionnaire: {
      targetMarket: 'Healthcare',
      idealCustomerProfile: 'CMO',
      targetGeographies: 'US/EU',
      dealSizeAverage: '$30k',
      currentSalesProcess: 'Outbound',
      monthlyMeetingGoal: '15 calls',
      monthlyBudget: '$6k',
      constraintsAndRequirements: 'HIPAA',
    },
    operationalMetrics: {
      reportingPeriod: 'November 2026',
      campaignStatus: 'Active',
      targetAccounts: 300,
      contactsReached: 280,
      totalReplies: 40,
      positiveReplies: 15,
      qualifiedProspects: 10,
      meetingsBooked: 6,
      meetingsCompleted: 5,
      dealsClosed: 1,
      revenueGenerated: 30000,
    },
    notes: 'Beta client',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };

  beforeEach(() => {
    const reg = ensureRegistryInitialized();
    registerClient(mockClientA, mockCompanyA);
    registerClient(mockClientB, mockCompanyB);
  });

  it('1. Admin creates client access with simple form: Client Name, Email, Password, Confirm Password', async () => {
    // A. Password mismatch validation
    const mismatchReq = new Request('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: mockClientA.id,
        email: 'founder@alphasystems.io',
        password: 'SecurePassword123!',
        confirmPassword: 'DifferentPassword456!',
        client: mockClientA,
        company: mockCompanyA,
      }),
    });
    const mismatchRes = await createAccessHandler(mismatchReq as any);
    expect(mismatchRes.status).toBe(400);
    const mismatchData = await mismatchRes.json();
    expect(mismatchData.error).toContain('Password and Confirm Password do not match');

    // B. Minimum password length validation
    const shortReq = new Request('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: mockClientA.id,
        email: 'founder@alphasystems.io',
        password: '123',
        confirmPassword: '123',
        client: mockClientA,
        company: mockCompanyA,
      }),
    });
    const shortRes = await createAccessHandler(shortReq as any);
    expect(shortRes.status).toBe(400);
    const shortData = await shortRes.json();
    expect(shortData.error).toContain('at least 6 characters');

    // C. Valid account creation
    const validReq = new Request('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: mockClientA.id,
        email: 'founder@alphasystems.io',
        password: 'AlphaStrongPassword2026!',
        confirmPassword: 'AlphaStrongPassword2026!',
        portalPasswordHash: hashPortalPassword('AlphaStrongPassword2026!'),
        client: mockClientA,
        company: mockCompanyA,
      }),
    });
    const validRes = await createAccessHandler(validReq as any);
    expect(validRes.status).toBe(200);
    const validData = await validRes.json();
    expect(validData.success).toBe(true);
    expect(validData.portalUrl).toContain('founder%40alphasystems.io');
    expect(validData.client.portalAccessStatus).toBe('Active');
    expect(validData.user.email).toBe('founder@alphasystems.io');
    // Ensure plaintext password was not stored
    expect(validData.user.portalPassword).toBeUndefined();
    expect(hasRegisteredCredentialHash('founder@alphasystems.io')).toBe(true);
  });

  it('2. Multi-tenant conflict prevention: cannot create account for existing email bound to another client', async () => {
    // Attempt to register founder@alphasystems.io under Client B
    const conflictReq = new Request('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientId: mockClientB.id,
        email: 'founder@alphasystems.io',
        password: 'SomeOtherPassword123!',
        confirmPassword: 'SomeOtherPassword123!',
        client: mockClientB,
        company: mockCompanyB,
      }),
    });
    const conflictRes = await createAccessHandler(conflictReq as any);
    expect(conflictRes.status).toBe(400);
    const conflictData = await conflictRes.json();
    expect(conflictData.error).toContain('already linked to client');
  });

  it('3. Simple Client Login: Direct authentication into authorized dashboard without onboarding steps', async () => {
    const loginReq = new Request('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'founder@alphasystems.io',
        password: 'AlphaStrongPassword2026!',
        clientId: mockClientA.id,
      }),
    });
    const loginRes = await authHandler(loginReq as any);
    expect(loginRes.status).toBe(200);
    const loginData = await loginRes.json();
    expect(loginData.success).toBe(true);
    expect(loginData.client.id).toBe(mockClientA.id);
    expect(loginData.company.name).toBe(mockCompanyA.name);
    expect(loginData.user.email).toBe('founder@alphasystems.io');
    expect(loginData.client.operationalMetrics.contactsReached).toBe(450);
  });

  it('4. Admin resets client password securely: new password works, old password fails', async () => {
    // Admin resets password for founder@alphasystems.io
    const resetReq = new Request('http://localhost:3000/api/client-portal/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'adminReset',
        clientId: mockClientA.id,
        email: 'founder@alphasystems.io',
        newPassword: 'BrandNewPassword2027!',
        confirmPassword: 'BrandNewPassword2027!',
      }),
    });
    const resetRes = await resetPasswordHandler(resetReq as any);
    expect(resetRes.status).toBe(200);
    const resetData = await resetRes.json();
    expect(resetData.success).toBe(true);
    expect(resetData.message).toContain('securely updated');

    // Attempt login with OLD password -> FAILS
    const oldLoginReq = new Request('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'founder@alphasystems.io',
        password: 'AlphaStrongPassword2026!', // Old password
        clientId: mockClientA.id,
      }),
    });
    const oldLoginRes = await authHandler(oldLoginReq as any);
    expect(oldLoginRes.status).toBe(401);
    const oldLoginData = await oldLoginRes.json();
    expect(oldLoginData.success).toBe(false);

    // Attempt login with NEW password -> SUCCEEDS
    const newLoginReq = new Request('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'founder@alphasystems.io',
        password: 'BrandNewPassword2027!', // New password
        clientId: mockClientA.id,
      }),
    });
    const newLoginRes = await authHandler(newLoginReq as any);
    expect(newLoginRes.status).toBe(200);
    const newLoginData = await newLoginRes.json();
    expect(newLoginData.success).toBe(true);
  });

  it('5. Admin revokes client access: client login immediately rejected with 403 Disabled', async () => {
    // Revoke access
    const revokeReq = new Request('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'revokeAccess',
        clientId: mockClientA.id,
        email: 'founder@alphasystems.io',
      }),
    });
    const revokeRes = await createAccessHandler(revokeReq as any);
    expect(revokeRes.status).toBe(200);
    const revokeData = await revokeRes.json();
    expect(revokeData.client.portalAccessStatus).toBe('Disabled');

    // Attempt login -> Rejected with 403 Forbidden
    const revokedLoginReq = new Request('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'founder@alphasystems.io',
        password: 'BrandNewPassword2027!',
        clientId: mockClientA.id,
      }),
    });
    const revokedLoginRes = await authHandler(revokedLoginReq as any);
    expect(revokedLoginRes.status).toBe(403);
    const revokedLoginData = await revokedLoginRes.json();
    expect(revokedLoginData.error).toContain('revoked');
  });

  it('6. Admin restores client access: client can log in again immediately', async () => {
    // Restore access
    const restoreReq = new Request('http://localhost:3000/api/client-portal/create-access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'restoreAccess',
        clientId: mockClientA.id,
        email: 'founder@alphasystems.io',
      }),
    });
    const restoreRes = await createAccessHandler(restoreReq as any);
    expect(restoreRes.status).toBe(200);
    const restoreData = await restoreRes.json();
    expect(restoreData.client.portalAccessStatus).toBe('Active');

    // Attempt login -> SUCCEEDS
    const restoredLoginReq = new Request('http://localhost:3000/api/client-portal/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'founder@alphasystems.io',
        password: 'BrandNewPassword2027!',
        clientId: mockClientA.id,
      }),
    });
    const restoredLoginRes = await authHandler(restoredLoginReq as any);
    expect(restoredLoginRes.status).toBe(200);
    const restoredLoginData = await restoredLoginRes.json();
    expect(restoredLoginData.success).toBe(true);
  });

  it('7. Client dashboard is strictly read-only: client edit attempts return 403 Forbidden', async () => {
    const clientEditReq = new Request('http://localhost:3000/api/client-portal/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isClientPortalUser: true,
        userEmail: 'founder@alphasystems.io',
        clientId: mockClientA.id,
        updatedMetrics: {
          contactsReached: 9999,
        },
      }),
    });
    const clientEditRes = await syncHandler(clientEditReq as any);
    expect(clientEditRes.status).toBe(403);
    const clientEditData = await clientEditRes.json();
    expect(clientEditData.error).toContain('Access Denied: Client accounts have strictly read-only access');
  });

  it('8. Strict Cross-Tenant Isolation: client cannot query another organization data', async () => {
    const crossTenantReq = new Request(
      `http://localhost:3000/api/client-portal/sync?clientId=${mockClientB.id}&userEmail=founder@alphasystems.io`,
      {
        method: 'GET',
      }
    );
    const crossTenantRes = await getSyncHandler(crossTenantReq as any);
    expect(crossTenantRes.status).toBe(403);
    const crossTenantData = await crossTenantRes.json();
    expect(crossTenantData.error).toContain('not authorized to access the requested client organization');
  });
});
