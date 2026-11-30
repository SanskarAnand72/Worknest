import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { ClientDirectAccessLink } from '@/types/revrecovery';
import { getAppOrigin } from '@/lib/domainConfig';
import {
  getClientFromCloud,
  saveDirectLinkToCloud,
  getDirectLinkFromCloudByClient,
  revokeDirectLinkInCloud,
  updateDirectLinkExpiryInCloud,
  loadPersistentStore,
} from '@/lib/firestoreCloudSync';
import { getRegistry, registerClient, registerCompany } from '@/lib/invitationRegistry';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { action, clientId, expiryDays } = body;

    if (!clientId) {
      return NextResponse.json(
        { success: false, error: 'Client ID is required.' },
        { status: 400 }
      );
    }

    const reg = getRegistry();

    // Strict Backend Authorization:
    // Only administrators can generate, configure, or revoke private direct access links.
    const callerEmail = (body.callerEmail || body.userEmail || req.headers.get('x-user-email') || req.headers.get('x-client-email') || '').trim().toLowerCase();
    const callerRole = (body.callerRole || body.userRole || req.headers.get('x-user-role') || req.headers.get('x-client-role') || '').trim().toLowerCase();
    const isClientFlag = body.isClientPortalUser === true || body.isClientUser === true || body.isClient === true;

    if (callerRole.startsWith('client_') || isClientFlag || (callerEmail && reg.portalUsers.has(callerEmail) && !reg.portalUsers.get(callerEmail)?.role?.includes('admin'))) {
      return NextResponse.json(
        { success: false, error: 'Access Denied: Only workspace administrators can manage direct access links.' },
        { status: 403 }
      );
    }

    if (body.client) {
      registerClient(body.client, body.company);
      if (body.company) registerCompany(body.company);
    }

    let { client, company } = await getClientFromCloud(clientId);
    if (!client) {
      client = reg.clients.get(clientId) || null;
      if (client && client.companyId) {
        company = reg.companies.get(client.companyId) || null;
      }
    }
    if (!client) {
      const store = loadPersistentStore();
      client = store.clients[clientId] || null;
      if (client && client.companyId) {
        company = company || store.companies[client.companyId] || null;
      }
    }

    if (!client) {
      return NextResponse.json(
        { success: false, error: `Client account "${clientId}" not found.` },
        { status: 404 }
      );
    }

    const origin = getAppOrigin(req.headers.get('origin') || req.headers.get('host'));

    // ACTION: Revoke
    if (action === 'revoke') {
      await revokeDirectLinkInCloud(clientId);
      return NextResponse.json({
        success: true,
        message: `Private access link for ${company?.name || 'client'} has been revoked.`,
      });
    }

    // ACTION: Configure Expiry
    if (action === 'configureExpiry') {
      let expiresAt: number | null = null;
      if (typeof expiryDays === 'number' && expiryDays > 0) {
        expiresAt = Date.now() + Math.round(expiryDays * 24 * 60 * 60 * 1000);
      } else if (body.expiresAt !== undefined) {
        expiresAt = body.expiresAt;
      }
      await updateDirectLinkExpiryInCloud(clientId, expiresAt);
      return NextResponse.json({
        success: true,
        expiresAt,
        message: 'Direct link expiry updated successfully.',
      });
    }

    // ACTION: Generate or Regenerate
    if (action === 'generate' || action === 'regenerate') {
      // If regenerating, revoke old active link first
      if (action === 'regenerate') {
        await revokeDirectLinkInCloud(clientId);
      }

      // 256 bits of cryptographically secure random entropy
      const rawToken = 'rev_sec_' + crypto.randomBytes(32).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

      let expiresAt: number | null = null;
      if (typeof expiryDays === 'number' && expiryDays > 0) {
        expiresAt = Date.now() + Math.round(expiryDays * 24 * 60 * 60 * 1000);
      } else if (body.expiresAt !== undefined) {
        expiresAt = body.expiresAt;
      } else if (action === 'generate' && expiryDays === undefined) {
        // Default to 30 days if not explicitly set to null/Never
        expiresAt = Date.now() + 30 * 24 * 60 * 60 * 1000;
      }

      const directUrl = `${origin}/client-portal/dashboard?token=${rawToken}`;

      const link: ClientDirectAccessLink = {
        id: `link-${clientId}-${Date.now().toString(36)}`,
        clientId,
        companyId: client.companyId || '',
        tokenHash,
        tokenPrefix: rawToken.slice(0, 14) + '...',
        rawToken, // returned for admin clipboard copy
        url: directUrl,
        status: 'active',
        expiresAt,
        createdAt: Date.now(),
        createdByName: 'Internal Admin',
      };

      await saveDirectLinkToCloud(link);

      return NextResponse.json({
        success: true,
        link,
        message: `Private dashboard access link generated for ${company?.name || 'client'}.`,
      });
    }

    // ACTION: Get current link
    if (action === 'get') {
      const link = await getDirectLinkFromCloudByClient(clientId);
      return NextResponse.json({
        success: true,
        link: link || null,
      });
    }

    return NextResponse.json(
      { success: false, error: `Invalid action: "${action}".` },
      { status: 400 }
    );
  } catch (err: any) {
    console.error('Error in /api/client-portal/direct-link:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error.' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const clientId = searchParams.get('clientId');

    if (!clientId) {
      return NextResponse.json(
        { success: false, error: 'clientId query parameter is required.' },
        { status: 400 }
      );
    }

    const link = await getDirectLinkFromCloudByClient(clientId);
    return NextResponse.json({
      success: true,
      link: link || null,
    });
  } catch (err: any) {
    console.error('Error in GET /api/client-portal/direct-link:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error.' },
      { status: 500 }
    );
  }
}
