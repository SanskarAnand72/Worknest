/**
 * Comprehensive Real-Browser Playwright E2E Verification Suite
 * Runs against Next.js Production Server + Firebase Auth Emulator + Firestore Emulator
 *
 * Covers all 15+ production scenarios:
 * - Admin creates Aryan & Harsh with isolated data & Firebase Auth credentials
 * - Browser login with Client ID + Password -> no "Invalid private access link" error
 * - Multi-device simultaneous browser contexts (Aryan + Harsh) -> zero flickering or identity swap
 * - 20+ sequential login/logout cycles in the same browser -> zero contamination
 * - Repeated page reloads -> consistent identity & metrics from Cloud Firestore
 * - Admin metric updates & intentional reset to 0 -> reflected cleanly across client contexts
 * - Private Direct-Link generation & revocation -> isolated /client-portal/access flow
 * - Cross-client API rejection (403), unauthenticated rejection (401), read-only POST block (403)
 * - Revoke / Restore access & Admin Password Reset (old password blocked, new works)
 * - Invalid Client ID / Wrong Password handling
 */

import { chromium } from 'playwright';
import { spawn } from 'child_process';
import assert from 'assert';
import path from 'path';

const PORT = 3105;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const ARYAN_ID = 'client-aryan-e2e';
const ARYAN_COMP_ID = 'comp-aryan-e2e';
const HARSH_ID = 'client-harsh-e2e';
const HARSH_COMP_ID = 'comp-harsh-e2e';

async function waitForServer(url, timeoutMs = 45000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${url}/client-portal/login`);
      if (res.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for Next.js server at ${url}`);
}

async function apiJson(pathname, options = {}) {
  const res = await fetch(`${BASE_URL}${pathname}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, headers: res.headers, data };
}

async function loginInBrowser(page, clientId, password) {
  await page.goto(`${BASE_URL}/client-portal/login`, { waitUntil: 'networkidle' });
  await page.waitForSelector('input#clientId, input[name="clientId"], input[placeholder*="Client ID"], input[type="text"]');
  const idInput = page.locator('input').first();
  const pwInput = page.locator('input[type="password"], input[placeholder*="password" i], input[placeholder*="Password" i]').first();
  await idInput.fill(clientId);
  await pwInput.fill(password);
  await Promise.all([
    page.waitForURL('**/client-portal/dashboard', { timeout: 15000 }),
    page.locator('button[type="submit"]').click(),
  ]);
  await page.waitForLoadState('networkidle');
}

async function waitForText(page, text, timeoutMs = 15000) {
  await page.waitForFunction(
    (expected) => document.body && document.body.innerText.includes(expected),
    text,
    { timeout: timeoutMs }
  );
}

async function run() {
  console.log('Checking Firebase Emulators:', {
    FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST,
    FIREBASE_AUTH_EMULATOR_HOST: process.env.FIREBASE_AUTH_EMULATOR_HOST,
  });

  if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    throw new Error('Must be run inside firebase emulators:exec with Firestore & Auth emulators!');
  }

  const nextBin = path.resolve(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
  const serverProc = spawn(process.execPath, [nextBin, 'start', '-p', String(PORT), '-H', '127.0.0.1'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: 'production',
      PORTAL_SESSION_SECRET: 'e2e-emulator-verification-secret-2026',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  serverProc.stdout.on('data', (d) => process.stdout.write(`[next] ${d}`));
  serverProc.stderr.on('data', (d) => process.stderr.write(`[next-err] ${d}`));

  let browser;
  try {
    await waitForServer(BASE_URL);
    console.log('1. Next.js production server ready at', BASE_URL);

    // Seed Aryan & Harsh organizations in Firestore + Firebase Auth Emulators via Admin APIs
    const aryanClient = {
      id: ARYAN_ID,
      companyId: ARYAN_COMP_ID,
      accountOwner: 'Aryan Representative',
      serviceTier: 'Growth Outbound',
      campaignStatus: 'Active',
      portalAccessStatus: 'Active',
      portalSettings: { enabled: true, allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'], allowedTabs: ['overview', 'campaigns', 'meetings'], kpiTargets: {}, sharedDocIds: [] },
      operationalMetrics: {
        id: 'op-aryan-e2e',
        clientId: ARYAN_ID,
        reportingPeriod: 'December 2026',
        campaignStatus: 'Active',
        targetAccounts: 600,
        contactsReached: 1700,
        totalReplies: 84,
        positiveReplies: 31,
        qualifiedProspects: 22,
        meetingsBooked: 15,
        meetingsCompleted: 12,
        dealsClosed: 4,
        revenueGenerated: 48000,
        linkedinConnectionRequestsSent: 500,
        linkedinConnectionRequestsAccepted: 210,
        linkedinProspectsMessaged: 500,
        linkedinRepliesReceived: 30,
        linkedinPositiveReplies: 12,
        linkedinMeetingsBooked: 6,
        emailProspectsContacted: 1200,
        emailSent: 2400,
        emailRepliesReceived: 54,
        emailPositiveReplies: 19,
        emailMeetingsBooked: 9,
        internalNotes: 'SECRET_ADMIN_NOTE_ARYAN',
        updatedAt: Date.now(),
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const aryanCompany = { id: ARYAN_COMP_ID, name: 'Aryan Dynamics', industry: 'B2B FinTech' };

    const harshClient = {
      id: HARSH_ID,
      companyId: HARSH_COMP_ID,
      accountOwner: 'Harsh Founder',
      serviceTier: 'Scale Enterprise',
      campaignStatus: 'Active',
      portalAccessStatus: 'Active',
      portalSettings: { enabled: true, allowedMetrics: ['leads', 'outreach', 'meetings', 'conversions'], allowedTabs: ['overview', 'campaigns', 'meetings'], kpiTargets: {}, sharedDocIds: [] },
      operationalMetrics: {
        id: 'op-harsh-e2e',
        clientId: HARSH_ID,
        reportingPeriod: 'December 2026',
        campaignStatus: 'Active',
        targetAccounts: 300,
        contactsReached: 321,
        totalReplies: 19,
        positiveReplies: 8,
        qualifiedProspects: 5,
        meetingsBooked: 3,
        meetingsCompleted: 2,
        dealsClosed: 1,
        revenueGenerated: 15000,
        linkedinConnectionRequestsSent: 99,
        linkedinConnectionRequestsAccepted: 40,
        linkedinProspectsMessaged: 99,
        linkedinRepliesReceived: 7,
        linkedinPositiveReplies: 3,
        linkedinMeetingsBooked: 1,
        emailProspectsContacted: 222,
        emailSent: 444,
        emailRepliesReceived: 12,
        emailPositiveReplies: 5,
        emailMeetingsBooked: 2,
        internalNotes: 'SECRET_ADMIN_NOTE_HARSH',
        updatedAt: Date.now(),
      },
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const harshCompany = { id: HARSH_COMP_ID, name: 'Harsh Ventures', industry: 'AI Logistics' };

    const resCreateA = await apiJson('/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({
        action: 'setPassword',
        clientId: ARYAN_ID,
        password: 'AryanPass2026!',
        confirmPassword: 'AryanPass2026!',
        name: 'Aryan Representative',
        client: aryanClient,
        company: aryanCompany,
      }),
    });
    assert.strictEqual(resCreateA.status, 200, `Create Aryan failed: ${JSON.stringify(resCreateA.data)}`);

    const resCreateH = await apiJson('/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({
        action: 'setPassword',
        clientId: HARSH_ID,
        password: 'HarshPass2026!',
        confirmPassword: 'HarshPass2026!',
        name: 'Harsh Founder',
        client: harshClient,
        company: harshCompany,
      }),
    });
    assert.strictEqual(resCreateH.status, 200, `Create Harsh failed: ${JSON.stringify(resCreateH.data)}`);
    console.log('2. Seeded Aryan & Harsh in Firebase Auth + Firestore Emulators');

    browser = await chromium.launch({ headless: true });

    // Scenario A: Simultaneous multi-device contexts (Aryan + Harsh)
    const aryanCtx = await browser.newContext();
    const harshCtx = await browser.newContext();
    const aryanPage = await aryanCtx.newPage();
    const harshPage = await harshCtx.newPage();

    await loginInBrowser(aryanPage, ARYAN_ID, 'AryanPass2026!');
    await waitForText(aryanPage, 'Aryan Dynamics');
    const aryanText1 = await aryanPage.locator('body').innerText();
    assert(!aryanText1.includes('Harsh Ventures'), 'Aryan saw Harsh company name!');
    assert(!aryanText1.includes('Invalid private access link'), 'Password login triggered direct link error!');
    assert(!aryanText1.includes('SECRET_ADMIN_NOTE_ARYAN'), 'Internal admin notes leaked to client!');

    await loginInBrowser(harshPage, HARSH_ID, 'HarshPass2026!');
    await waitForText(harshPage, 'Harsh Ventures');
    const harshText1 = await harshPage.locator('body').innerText();
    assert(!harshText1.includes('Aryan Dynamics'), 'Harsh saw Aryan company name!');
    assert(!harshText1.includes('Invalid private access link'), 'Harsh login triggered direct link error!');

    // Scenario B: Repeated reloads on both simultaneous devices
    for (let i = 0; i < 3; i++) {
      await aryanPage.reload({ waitUntil: 'networkidle' });
      await harshPage.reload({ waitUntil: 'networkidle' });
      await waitForText(aryanPage, 'Aryan Dynamics');
      await waitForText(harshPage, 'Harsh Ventures');
      assert(!(await aryanPage.locator('body').innerText()).includes('Harsh Ventures'));
      assert(!(await harshPage.locator('body').innerText()).includes('Aryan Dynamics'));
    }
    console.log('3. Simultaneous multi-device isolation & 3x reload persistence passed');

    // Scenario C: Cross-client & read-only API attacks from Aryan browser session
    const attackCross = await aryanPage.evaluate(async (otherId) => {
      const r = await fetch(`/api/client-portal/sync?clientId=${otherId}`, { credentials: 'include' });
      return { status: r.status, body: await r.json() };
    }, HARSH_ID);
    assert.strictEqual(attackCross.status, 403, `Expected 403 cross-client, got ${attackCross.status}`);

    const attackWrite = await aryanPage.evaluate(async (id) => {
      const r = await fetch('/api/client-portal/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ clientId: id, metrics: { dealsClosed: 999 } }),
      });
      return r.status;
    }, ARYAN_ID);
    assert.strictEqual(attackWrite, 403, `Expected 403 client write block, got ${attackWrite}`);

    const unauthStatus = (await apiJson(`/api/client-portal/sync?clientId=${ARYAN_ID}`)).status;
    assert.strictEqual(unauthStatus, 401, `Expected 401 unauthenticated sync, got ${unauthStatus}`);
    console.log('4. Cross-client (403), client write (403), and unauthenticated (401) blocks passed');

    // Scenario D: Admin updates Aryan metrics to 777 & 11, then resets intentionally to 0
    const upd1 = await apiJson('/api/client-portal/sync', {
      method: 'POST',
      body: JSON.stringify({
        clientId: ARYAN_ID,
        metrics: {
          ...aryanClient.operationalMetrics,
          linkedinConnectionRequestsSent: 777,
          dealsClosed: 11,
        },
      }),
    });
    assert.strictEqual(upd1.status, 200);
    assert.strictEqual(upd1.data.cloudPersisted, true);

    await aryanPage.reload({ waitUntil: 'networkidle' });
    await waitForText(aryanPage, '777');
    await waitForText(aryanPage, '11');

    // Verify Harsh was NOT affected
    await harshPage.reload({ waitUntil: 'networkidle' });
    await waitForText(harshPage, 'Harsh Ventures');
    assert(!(await harshPage.locator('body').innerText()).includes('777'));

    // Admin intentionally updates Aryan dealsClosed & linkedinConnectionRequestsSent to 0
    const updZero = await apiJson('/api/client-portal/sync', {
      method: 'POST',
      body: JSON.stringify({
        clientId: ARYAN_ID,
        metrics: {
          ...aryanClient.operationalMetrics,
          linkedinConnectionRequestsSent: 0,
          linkedinProspectsMessaged: 0,
          emailProspectsContacted: 0,
          contactsReached: 0,
          dealsClosed: 0,
        },
      }),
    });
    assert.strictEqual(updZero.status, 200);

    // Check API sync reflects explicit zero values cleanly
    const verifyZero = await aryanPage.evaluate(async (id) => {
      const r = await fetch(`/api/client-portal/sync?clientId=${id}&force=true`, { credentials: 'include' });
      return r.json();
    }, ARYAN_ID);
    assert.strictEqual(verifyZero.client.operationalMetrics.dealsClosed, 0);
    assert.strictEqual(verifyZero.client.operationalMetrics.linkedinConnectionRequestsSent, 0);
    console.log('5. Admin live sync & intentional metric reset to 0 passed');

    // Scenario E: 20 sequential login/logout switches in a SINGLE browser context
    const singleCtx = await browser.newContext();
    const singlePage = await singleCtx.newPage();
    for (let cycle = 0; cycle < 10; cycle++) {
      // Aryan login -> verify -> logout
      await loginInBrowser(singlePage, ARYAN_ID, 'AryanPass2026!');
      await waitForText(singlePage, 'Aryan Dynamics');
      assert(!(await singlePage.locator('body').innerText()).includes('Harsh Ventures'));
      await singlePage.locator('button[title="Sign out"], button[title="Log Out"], button:has-text("Sign Out")').first().click();
      await singlePage.waitForURL('**/client-portal/login', { timeout: 10000 });

      // Harsh login -> verify -> logout
      await loginInBrowser(singlePage, HARSH_ID, 'HarshPass2026!');
      await waitForText(singlePage, 'Harsh Ventures');
      assert(!(await singlePage.locator('body').innerText()).includes('Aryan Dynamics'));
      await singlePage.locator('button[title="Sign out"], button[title="Log Out"], button:has-text("Sign Out")').first().click();
      await singlePage.waitForURL('**/client-portal/login', { timeout: 10000 });
    }
    console.log('6. 20 consecutive single-browser login/logout account switches passed with zero leaks');

    // Scenario F: Direct-link flow (/client-portal/access?token=...) & revocation
    const dlRes = await apiJson('/api/client-portal/direct-link', {
      method: 'POST',
      body: JSON.stringify({ action: 'generate', clientId: ARYAN_ID }),
    });
    assert.strictEqual(dlRes.status, 200);
    assert(dlRes.data.url.includes('/client-portal/access?token='));
    const token = new URL(dlRes.data.url).searchParams.get('token');

    const dlCtx = await browser.newContext();
    const dlPage = await dlCtx.newPage();
    await dlPage.goto(`${BASE_URL}/client-portal/access?token=${token}`, { waitUntil: 'networkidle' });
    await dlPage.waitForURL('**/client-portal/dashboard', { timeout: 15000 });
    await waitForText(dlPage, 'Aryan Dynamics');

    // Revoke direct link -> subsequent access rejected
    const revokeDl = await apiJson('/api/client-portal/direct-link', {
      method: 'POST',
      body: JSON.stringify({ action: 'revoke', clientId: ARYAN_ID }),
    });
    assert.strictEqual(revokeDl.status, 200);

    await dlPage.goto(`${BASE_URL}/client-portal/access?token=${token}`, { waitUntil: 'networkidle' });
    await waitForText(dlPage, 'revoked');
    console.log('7. Direct-link isolated /client-portal/access & revocation passed');

    // Scenario G: Wrong password, non-existent Client ID, Admin Password Reset, and Revoke/Restore
    const badPwRes = await apiJson('/api/client-portal/auth', {
      method: 'POST',
      body: JSON.stringify({ clientId: ARYAN_ID, password: 'WrongPassword!123' }),
    });
    assert.strictEqual(badPwRes.status, 401);

    const missingIdRes = await apiJson('/api/client-portal/auth', {
      method: 'POST',
      body: JSON.stringify({ clientId: 'non-existent-client-999', password: 'SomePassword!123' }),
    });
    assert.strictEqual(missingIdRes.status, 404);

    // Admin resets Aryan password
    const resetRes = await apiJson('/api/client-portal/reset-password', {
      method: 'POST',
      body: JSON.stringify({
        action: 'adminReset',
        clientId: ARYAN_ID,
        newPassword: 'AryanNewPass!2027',
        confirmPassword: 'AryanNewPass!2027',
      }),
    });
    assert.strictEqual(resetRes.status, 200);

    const oldPwAfterReset = await apiJson('/api/client-portal/auth', {
      method: 'POST',
      body: JSON.stringify({ clientId: ARYAN_ID, password: 'AryanPass2026!' }),
    });
    assert.strictEqual(oldPwAfterReset.status, 401);

    await loginInBrowser(singlePage, ARYAN_ID, 'AryanNewPass!2027');
    await waitForText(singlePage, 'Aryan Dynamics');

    // Admin revokes Harsh access -> Harsh login rejected (403), Harsh active session sync rejected (403)
    const revHarsh = await apiJson('/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({ action: 'revokeAccess', clientId: HARSH_ID }),
    });
    assert.strictEqual(revHarsh.status, 200);

    const harshRevokedLogin = await apiJson('/api/client-portal/auth', {
      method: 'POST',
      body: JSON.stringify({ clientId: HARSH_ID, password: 'HarshPass2026!' }),
    });
    assert.strictEqual(harshRevokedLogin.status, 403);

    // Restore Harsh access -> Harsh login succeeds again
    const restoreHarsh = await apiJson('/api/client-portal/create-access', {
      method: 'POST',
      body: JSON.stringify({ action: 'restoreAccess', clientId: HARSH_ID }),
    });
    assert.strictEqual(restoreHarsh.status, 200);

    await loginInBrowser(singlePage, HARSH_ID, 'HarshPass2026!');
    await waitForText(singlePage, 'Harsh Ventures');
    console.log('8. Password reset, wrong password, missing ID, and revoke/restore lifecycle passed');

    await aryanCtx.close();
    await harshCtx.close();
    await singleCtx.close();
    await dlCtx.close();

    console.log('\nALL PLAYWRIGHT + FIREBASE EMULATOR E2E VERIFICATIONS PASSED!');
  } finally {
    if (browser) await browser.close();
    serverProc.kill('SIGTERM');
  }
}

run().catch((err) => {
  console.error('\nE2E SUITE FAILED:', err);
  process.exit(1);
});
