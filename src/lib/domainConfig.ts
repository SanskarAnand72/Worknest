/**
 * Production Domain Configuration & Canonical Origin Resolution
 *
 * New Primary Production Domain: https://revrecovery-dashboard.vercel.app
 * Deprecated Old Domain: https://worknest-seven-rosy.vercel.app
 */

export const PRODUCTION_DOMAIN = 'https://revrecovery-dashboard.vercel.app';

export const DEPRECATED_DOMAINS = [
  'worknest-seven-rosy.vercel.app',
  'worknest-seven-rosy',
];

/**
 * Resolves the canonical base origin for client login links, verification URLs, and redirects.
 * Ensures that even if the app is currently loaded from a legacy domain or bookmark,
 * all generated links always use the new production domain (https://revrecovery-dashboard.vercel.app).
 * Supports local development (localhost / 127.0.0.1) seamlessly.
 */
export function getAppOrigin(incomingOrigin?: string | null): string {
  // 1. Check incoming request or caller-provided origin
  if (incomingOrigin && typeof incomingOrigin === 'string' && incomingOrigin !== 'null' && incomingOrigin !== 'undefined') {
    const trimmed = incomingOrigin.trim().replace(/\/+$/, '');
    if (DEPRECATED_DOMAINS.some((d) => trimmed.includes(d))) {
      return PRODUCTION_DOMAIN;
    }
    if (trimmed.includes('localhost') || trimmed.includes('127.0.0.1') || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
  }

  // 2. Explicit environment variable
  const envUrl = process.env.NEXT_PUBLIC_APP_URL || process.env.NEXT_PUBLIC_SITE_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim().length > 0) {
    const trimmed = envUrl.trim().replace(/\/+$/, '');
    if (!DEPRECATED_DOMAINS.some((d) => trimmed.includes(d))) {
      return trimmed;
    }
  }

  // 3. Check browser window.location if in client-side environment with a valid origin
  if (typeof window !== 'undefined' && window.location?.origin) {
    const locOrigin = window.location.origin;
    if (locOrigin && locOrigin !== 'null' && locOrigin !== 'undefined' && !locOrigin.startsWith('undefined') && locOrigin !== 'http://localhost') {
      // If user loaded the app from the old deprecated domain, migrate to the new production domain
      if (DEPRECATED_DOMAINS.some((d) => locOrigin.includes(d))) {
        return PRODUCTION_DOMAIN;
      }
      // If running locally, retain localhost for developer workflow
      if (locOrigin.includes('localhost') || locOrigin.includes('127.0.0.1')) {
        return locOrigin;
      }
      if (locOrigin.startsWith('http://') || locOrigin.startsWith('https://')) {
        return locOrigin;
      }
    }
  }

  // 4. Default to canonical production domain
  return PRODUCTION_DOMAIN;
}

/**
 * Generates the direct client portal login link
 */
export function getClientPortalLoginUrl(
  email?: string,
  clientId?: string,
  requestOrigin?: string | null
): string {
  const origin = getAppOrigin(requestOrigin);
  const params = new URLSearchParams();
  if (email && email.trim()) {
    params.set('email', email.trim().toLowerCase());
  }
  if (clientId && clientId.trim()) {
    params.set('clientId', clientId.trim());
  }
  const queryString = params.toString();
  return `${origin}/client-portal/login${queryString ? `?${queryString}` : ''}`;
}

/**
 * Sanitizes any URL to ensure it never uses the deprecated legacy domain
 */
export function sanitizePortalUrl(url: string | undefined | null): string {
  if (!url || typeof url !== 'string') return '';
  let updated = url;
  for (const dep of DEPRECATED_DOMAINS) {
    if (updated.includes(dep)) {
      updated = updated.replace(`https://${dep}`, PRODUCTION_DOMAIN).replace(`http://${dep}`, PRODUCTION_DOMAIN);
    }
  }
  return updated;
}
