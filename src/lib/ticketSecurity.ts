import ticketOrigins from '@/data/ticket-origins.json';

// These rules are also consumed by the static security-header generator.
// Official integration references:
// https://qtickets.help/article/site-integration/
// https://qtickets.help/article/instagram-sales/
// https://ticketscloud.readthedocs.io/ru/stable/simple/payment_systems/
// https://ticketscloud.com/static/scripts/widget/tcwidget.js
// https://yandex.ru/dev/afisha/afisha_widget/doc/ru/concepts/install
// https://dev.timepad.ru/widget/widget-settings/
// https://dev.timepad.ru/widget/add-client-id/
type OperatorOrigins = {
  frameSrc: readonly string[];
  scriptSrc: readonly string[];
  scriptPaths: Readonly<Record<string, readonly string[]>>;
};

const operators: Readonly<Record<string, OperatorOrigins>> = ticketOrigins;

function parseHttpsUrl(value: unknown): URL | undefined {
  // Require an unambiguous absolute URL; URL() otherwise repairs whitespace
  // and backslashes in ways that obscure the configured authority.
  if (typeof value !== 'string' || !/^https:\/\//i.test(value) || /[\u0000-\u0020\u007f\\]/.test(value)) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hostname.endsWith('.')) return undefined;
    return url;
  } catch {
    return undefined;
  }
}

function matchesOrigin(url: URL, allowedOrigin: string): boolean {
  const wildcardPrefix = 'https://*.';
  if (allowedOrigin.startsWith(wildcardPrefix)) {
    const suffix = `.${allowedOrigin.slice(wildcardPrefix.length)}`;
    // A tenant wildcard never includes the apex or a deceptive suffix host.
    if (!url.hostname.endsWith(suffix)) return false;
    const tenant = url.hostname.slice(0, -suffix.length);
    return tenant.split('.').every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
  }
  return url.origin === allowedOrigin;
}

/** A configured provider may embed only its own approved HTTPS services. */
export function secureTicketUrl(
  operator: unknown,
  kind: 'frame' | 'script',
  value: unknown,
): string | undefined {
  if (typeof operator !== 'string' || !Object.prototype.hasOwnProperty.call(operators, operator)) return undefined;
  const url = parseHttpsUrl(value);
  if (!url) return undefined;
  const rules = operators[operator];
  const origins = kind === 'frame' ? rules.frameSrc : kind === 'script' ? rules.scriptSrc : [];
  if (!origins.some((origin) => matchesOrigin(url, origin))) return undefined;
  // Tenant pages are valid frames, but never a source of executable parent-page
  // JavaScript. Only the documented loader path is accepted, including on apex.
  if (kind === 'script' && !rules.scriptPaths[url.origin]?.includes(url.pathname)) return undefined;
  return url.href;
}

/** Legal documents may live on a different HTTPS site from the ticket service. */
export function secureLegalUrl(value: unknown): string | undefined {
  return parseHttpsUrl(value)?.href;
}
