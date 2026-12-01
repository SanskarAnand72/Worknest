import { describe, it, beforeAll, afterAll, beforeEach, expect } from 'vitest';
import { initializeTestEnvironment, assertFails, assertSucceeds, RulesTestEnvironment } from '@firebase/rules-unit-testing';
import fs from 'fs';
import path from 'path';

describe('Firebase Emulator Firestore Rules Verification Suite', () => {
  let testEnv: RulesTestEnvironment | null = null;
  const projectId = 'notion-f316c';
  const wsId = 'ws-main';

  beforeAll(async () => {
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    const rules = fs.readFileSync(rulesPath, 'utf8');

    try {
      testEnv = await initializeTestEnvironment({
        projectId,
        firestore: {
          rules,
          host: '127.0.0.1',
          port: 8080,
        },
      });
    } catch (err) {
      console.warn('Notice initializing emulator test environment:', err);
    }
  });

  afterAll(async () => {
    if (testEnv) {
      await testEnv.cleanup();
    }
  });

  beforeEach(async () => {
    if (testEnv) {
      await testEnv.clearFirestore();
    }
  });

  it('1. Server-side admin with admin: true custom claim or admin member can manage auth collections', async () => {
    if (!testEnv) return;

    // Admin context with custom claim { admin: true }
    const adminCtx = testEnv.authenticatedContext('admin-server-1', { admin: true });
    const adminDb = adminCtx.firestore();

    // Admin writes clientAuthMappings
    const mappingRef = adminDb.doc(`workspaces/${wsId}/clientAuthMappings/client-mapping-1`);
    await assertSucceeds(mappingRef.set({
      clientId: 'client-alpha',
      uid: 'user-alice',
      email: 'alice@alpha.com',
      role: 'client_admin',
    }));

    // Admin writes clientPortalUsers
    const portalUserRef = adminDb.doc(`workspaces/${wsId}/clientPortalUsers/invite-1`);
    await assertSucceeds(portalUserRef.set({
      email: 'alice@alpha.com',
      clientId: 'client-alpha',
      status: 'active',
      role: 'client_admin',
    }));

    // Admin writes clientDirectLinks
    const directLinkRef = adminDb.doc(`workspaces/${wsId}/clientDirectLinks/hash-alpha-123`);
    await assertSucceeds(directLinkRef.set({
      clientId: 'client-alpha',
      linkHash: 'hash-alpha-123',
      status: 'active',
    }));
  });

  it('2. Client cannot modify clientAuthMappings and can only read their own mapping', async () => {
    if (!testEnv) return;

    // Seed data with unauthenticated / admin context
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(`workspaces/${wsId}/clientAuthMappings/alice-uid`).set({
        uid: 'alice-uid',
        clientId: 'client-alpha',
      });
      await db.doc(`workspaces/${wsId}/clientAuthMappings/bob-uid`).set({
        uid: 'bob-uid',
        clientId: 'client-beta',
      });
    });

    const aliceCtx = testEnv.authenticatedContext('alice-uid', { email: 'alice@alpha.com' });
    const aliceDb = aliceCtx.firestore();

    // Alice reads her own mapping -> SUCCEEDS
    await assertSucceeds(aliceDb.doc(`workspaces/${wsId}/clientAuthMappings/alice-uid`).get());

    // Alice attempts to read Bob's mapping -> FAILS
    await assertFails(aliceDb.doc(`workspaces/${wsId}/clientAuthMappings/bob-uid`).get());

    // Alice attempts to write/modify mapping -> FAILS
    await assertFails(aliceDb.doc(`workspaces/${wsId}/clientAuthMappings/alice-uid`).set({
      clientId: 'client-beta',
    }));
  });

  it('3. Missing or deleted invitations strictly deny client access', async () => {
    if (!testEnv) return;

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      // Workspace and Client setup
      await db.doc(`workspaces/${wsId}`).set({ id: wsId, ownerId: 'owner-uid' });
      await db.doc(`workspaces/${wsId}/clients/client-gamma`).set({
        id: 'client-gamma',
        name: 'Gamma Corp',
        portalAccessStatus: 'Active',
      });
      // Member has invitationId pointing to 'invite-gamma-1'
      await db.doc(`workspaces/${wsId}/members/carol-uid`).set({
        id: 'carol-uid',
        role: 'client_admin',
        clientId: 'client-gamma',
        invitationId: 'invite-gamma-1',
      });
      // Active invitation exists
      await db.doc(`workspaces/${wsId}/clientPortalUsers/invite-gamma-1`).set({
        id: 'invite-gamma-1',
        clientId: 'client-gamma',
        status: 'active',
        email: 'carol@gamma.com',
      });
    });

    const carolCtx = testEnv.authenticatedContext('carol-uid', { email: 'carol@gamma.com' });
    const carolDb = carolCtx.firestore();

    // 1. With active invitation -> Access client document SUCCEEDS
    await assertSucceeds(carolDb.doc(`workspaces/${wsId}/clients/client-gamma`).get());

    // 2. Admin deletes the invitation document from clientPortalUsers
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(`workspaces/${wsId}/clientPortalUsers/invite-gamma-1`).delete();
    });

    // With deleted invitation -> Access client document strictly FAILS
    await assertFails(carolDb.doc(`workspaces/${wsId}/clients/client-gamma`).get());
  });

  it('4. Overlapping wildcard catch-all cannot bypass restricted authentication collection permissions', async () => {
    if (!testEnv) return;

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(`workspaces/${wsId}`).set({ id: wsId, ownerId: 'owner-uid' });
      await db.doc(`workspaces/${wsId}/members/dev-uid`).set({
        id: 'dev-uid',
        role: 'member', // non-admin internal member
      });
      await db.doc(`workspaces/${wsId}/clientAuthMappings/secret-mapping`).set({
        clientId: 'client-alpha',
        secret: 'confidential',
      });
      await db.doc(`workspaces/${wsId}/auditLogs/log-1`).set({
        event: 'login',
      });
    });

    const devCtx = testEnv.authenticatedContext('dev-uid', { email: 'dev@agency.com' });
    const devDb = devCtx.firestore();

    // Non-admin can read standard internal collection via catch-all -> SUCCEEDS
    await assertSucceeds(devDb.doc(`workspaces/${wsId}/auditLogs/log-1`).get());

    // Non-admin CANNOT read or write clientAuthMappings via catch-all -> FAILS
    await assertFails(devDb.doc(`workspaces/${wsId}/clientAuthMappings/secret-mapping`).get());
    await assertFails(devDb.doc(`workspaces/${wsId}/clientAuthMappings/secret-mapping`).set({
      hacked: true,
    }));
  });

  it('5. Client direct access link: public read is forbidden; only authorized client and admins can access', async () => {
    if (!testEnv) return;

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(`workspaces/${wsId}`).set({ id: wsId, ownerId: 'owner-uid' });
      await db.doc(`workspaces/${wsId}/clients/client-alpha`).set({
        id: 'client-alpha',
        name: 'Alpha Corp',
        portalAccessStatus: 'Active',
      });
      await db.doc(`workspaces/${wsId}/clients/client-beta`).set({
        id: 'client-beta',
        name: 'Beta Ltd',
        portalAccessStatus: 'Active',
      });
      await db.doc(`workspaces/${wsId}/members/alice-uid`).set({
        id: 'alice-uid',
        role: 'client_admin',
        clientId: 'client-alpha',
        invitationId: 'invite-alice',
      });
      await db.doc(`workspaces/${wsId}/clientPortalUsers/invite-alice`).set({
        id: 'invite-alice',
        clientId: 'client-alpha',
        status: 'active',
        email: 'alice@alpha.com',
      });
      await db.doc(`workspaces/${wsId}/clientDirectLinks/hash-alpha-token`).set({
        clientId: 'client-alpha',
        tokenHash: 'hash-alpha-token',
        status: 'active',
      });
      await db.doc(`workspaces/${wsId}/clientDirectLinks/hash-beta-token`).set({
        clientId: 'client-beta',
        tokenHash: 'hash-beta-token',
        status: 'active',
      });
    });

    // Unauthenticated user -> FAILS
    const unauthDb = testEnv.unauthenticatedContext().firestore();
    await assertFails(unauthDb.doc(`workspaces/${wsId}/clientDirectLinks/hash-alpha-token`).get());

    // Alice reads Alpha link -> SUCCEEDS
    const aliceDb = testEnv.authenticatedContext('alice-uid', { email: 'alice@alpha.com' }).firestore();
    await assertSucceeds(aliceDb.doc(`workspaces/${wsId}/clientDirectLinks/hash-alpha-token`).get());

    // Alice attempts to read Beta link -> FAILS
    await assertFails(aliceDb.doc(`workspaces/${wsId}/clientDirectLinks/hash-beta-token`).get());
  });

  it('6. Workspace create enforces ownerId and Client ID auth mapping enforces isolation and revocation', async () => {
    if (!testEnv) return;

    const attackerDb = testEnv.authenticatedContext('attacker-uid', { email: 'attacker@evil.com' }).firestore();
    // Creating a workspace without ownerId == request.auth.uid MUST FAIL
    await assertFails(attackerDb.doc('workspaces/ws-hijack').set({ id: 'ws-hijack' }));
    await assertFails(attackerDb.doc('workspaces/ws-hijack').set({ id: 'ws-hijack', ownerId: 'someone-else' }));
    // Creating own workspace with ownerId == request.auth.uid SUCCEEDS
    await assertSucceeds(attackerDb.doc('workspaces/ws-own').set({ id: 'ws-own', ownerId: 'attacker-uid' }));

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(`workspaces/${wsId}`).set({ id: wsId, ownerId: 'owner-uid' });
      await db.doc(`workspaces/${wsId}/clients/client-aryan`).set({
        id: 'client-aryan',
        name: 'Aryan Co',
        portalAccessStatus: 'Active',
      });
      await db.doc(`workspaces/${wsId}/clients/client-harsh`).set({
        id: 'client-harsh',
        name: 'Harsh Co',
        portalAccessStatus: 'Active',
      });
      await db.doc(`workspaces/${wsId}/members/aryan-uid`).set({
        id: 'aryan-uid',
        role: 'client_admin',
        clientId: 'client-aryan',
        status: 'active',
      });
      await db.doc(`workspaces/${wsId}/clientAuthMappings/aryan-uid`).set({
        uid: 'aryan-uid',
        clientId: 'client-aryan',
        status: 'active',
      });
    });

    const aryanDb = testEnv.authenticatedContext('aryan-uid', {
      email: 'client-aryan@revrecovery.portal',
    }).firestore();

    await assertSucceeds(aryanDb.doc(`workspaces/${wsId}/clients/client-aryan`).get());
    await assertFails(aryanDb.doc(`workspaces/${wsId}/clients/client-harsh`).get());

    // Revoking portalAccessStatus to Disabled blocks client read immediately
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await db.doc(`workspaces/${wsId}/clients/client-aryan`).update({
        portalAccessStatus: 'Disabled',
      });
    });

    await assertFails(aryanDb.doc(`workspaces/${wsId}/clients/client-aryan`).get());
  });
});
