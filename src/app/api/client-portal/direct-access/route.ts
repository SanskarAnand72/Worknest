import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { Client, Company, ClientPortalUser } from '@/types/revrecovery';
import {
  getClientFromCloud,
  getDirectLinkFromCloudByHash,
  loadPersistentStore,
  saveDirectLinkToCloud,
} from '@/lib/firestoreCloudSync';
import { getRegistry, registerClient, registerCompany } from '@/lib/invitationRegistry';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const token = body.token || body.accessToken;

    if (!token || typeof token !== 'string' || !token.trim()) {
      return NextResponse.json(
        { success: false, error: 'Access token is required.' },
        { status: 400 }
      );
    }

    const trimmedToken = token.trim();
    const tokenHash = crypto.createHash('sha256').update(trimmedToken).digest('hex');

    // 1. Look up direct access link by token hash
    const link = await getDirectLinkFromCloudByHash(tokenHash);

    if (!link) {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Denied: Invalid private access link. Please verify your link or contact your account manager.',
        },
        { status: 403 }
      );
    }

    // 2. Validate revocation status
    if (link.status === 'revoked') {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Revoked: This private access link has been revoked by your account administrator.',
        },
        { status: 403 }
      );
    }

    // 3. Validate expiration
    if (link.expiresAt !== null && typeof link.expiresAt === 'number' && Date.now() > link.expiresAt) {
      return NextResponse.json(
        {
          success: false,
          error: 'Access Expired: This private access link has expired. Please contact your account manager to request a new link.',
        },
        { status: 403 }
      );
    }

    // 4. Load client & company records
    const reg = getRegistry();
    let { client, company } = await getClientFromCloud(link.clientId);

    if (!client) {
      client = reg.clients.get(link.clientId) || null;
      if (client && client.companyId) {
        company = reg.companies.get(client.companyId) || null;
      }
    }

    if (!client) {
      const store = loadPersistentStore();
      client = store.clients[link.clientId] || null;
      if (client && client.companyId) {
        company = company || store.companies[client.companyId] || null;
      }
    }

    if (!client) {
      return NextResponse.json(
        {
          success: false,
          error: 'Client organization record could not be retrieved. Please contact your account manager.',
        },
        { status: 404 }
      );
    }

    if (!company && client.companyId) {
      const store = loadPersistentStore();
      company = store.companies[client.companyId] || reg.companies.get(client.companyId) || null;
    }

    if (!company) {
      return NextResponse.json(
        {
          success: false,
          error: 'Client company profile could not be retrieved. Please contact your account manager.',
        },
        { status: 404 }
      );
    }

    registerCompany(company);
    registerClient(client, company);

    // Update lastUsedAt asynchronously
    link.lastUsedAt = Date.now();
    saveDirectLinkToCloud(link).catch(() => {});

    // 5. Sanitize metrics: strictly omit internalNotes
    let sanitizedMetrics = undefined;
    if (client.operationalMetrics) {
      sanitizedMetrics = {
        ...client.operationalMetrics,
        internalNotes: undefined, // strictly hidden from client
      };
    }

    const sanitizedClient: Client = {
      ...client,
      operationalMetrics: sanitizedMetrics,
      notes: '', // internal notes hidden
      directAccessLink: {
        id: link.id,
        clientId: link.clientId,
        companyId: link.companyId,
        tokenHash: link.tokenHash,
        tokenPrefix: link.tokenPrefix,
        url: '', // omit raw token from response for safety
        status: link.status,
        expiresAt: link.expiresAt,
        createdAt: link.createdAt,
      },
    };

    // Virtual authenticated client portal user session
    const user: ClientPortalUser = {
      id: `cpu-direct-${link.clientId}-${tokenHash.slice(0, 8)}`,
      email: client.contactEmail || `portal-${link.clientId}@revrecovery.internal`,
      name: company.name,
      clientId: client.id,
      clientName: company.name,
      role: 'client_guest',
      status: 'active',
      accessType: 'direct_link',
      directLinkTokenHash: tokenHash,
      invitedBy: 'Direct Private Link',
      invitedAt: link.createdAt,
      lastLoginAt: Date.now(),
      createdAt: link.createdAt,
    };

    return NextResponse.json({
      success: true,
      clientId: client.id,
      client: sanitizedClient,
      company,
      user,
      expiresAt: link.expiresAt,
      message: 'Access granted via private direct link.',
    });
  } catch (err: any) {
    console.error('Error in /api/client-portal/direct-access:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error during direct access validation.' },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Token parameter is required.' },
        { status: 400 }
      );
    }

    // Re-use POST logic
    const postReq = new NextRequest(req.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    });

    return POST(postReq);
  } catch (err: any) {
    console.error('Error in GET /api/client-portal/direct-access:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Internal server error.' },
      { status: 500 }
    );
  }
}
