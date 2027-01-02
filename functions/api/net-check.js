/**
 * Cloudflare Pages Function: GET /api/net-check
 * Returns real Cloudflare-observed exit IP (masked + optional full), ASN, ISP/org,
 * geolocation, timezone, edge colo, and IPv6 flag for the client's Claude network checkup.
 */

import { support, CHECKED } from '../../lib/regions.js';

const DATACENTER_HINTS = /(amazon|aws|google|microsoft|azure|digitalocean|linode|akamai|vultr|hetzner|ovh|choopa|oracle|alibaba|tencent|cloudflare|hosthatch|racknerd|contabo|leaseweb|m247|datacamp)/i;

function maskIp(ip) {
  if (!ip) return '-';
  if (ip.includes(':')) {
    const parts = ip.split(':');
    return `${parts.slice(0, 2).join(':')}:*:*:*`;
  }
  const oct = ip.split('.');
  return oct.length === 4 ? `${oct[0]}.${oct[1]}.*.*` : '-';
}

export async function onRequest({request}) {
  if(request.method!=='GET')return new Response(null,{status:405});
  if(request.headers.get('Sec-Fetch-Site')==='cross-site')return new Response(null,{status:403});
  const cf = request.cf || {};
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const country = cf.country || 'UNKNOWN';
  const region = cf.region || '';
  const city = cf.city || '';
  const timezone = cf.timezone || '';
  const asn = cf.asn || null;
  const org = cf.asOrganization || 'Unknown ISP';
  const colo = cf.colo || '';
  const isIpv6 = ip.includes(':');
  const services = support(country);
  const datacenterHint = DATACENTER_HINTS.test(org);

  return new Response(
    JSON.stringify({
      checkedAt: new Date().toISOString(),
      ipMasked: maskIp(ip),
      ...(new URL(request.url).searchParams.get('full')==='1' ? {ipFull:ip}:{}),
      isIpv6,
      country,
      region,
      city,
      timezone,
      asn,
      org,
      colo,
      httpProtocol: cf.httpProtocol || '',
      tlsVersion: cf.tlsVersion || '',
      services,
      regionsCheckedAt: CHECKED,
      flags: {
        restrictedRegion: services.claude === false,
        datacenterHint,
      },
    }),
    {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'Cross-Origin-Resource-Policy':'same-origin',
        'X-Content-Type-Options':'nosniff',
      },
    },
  );
}
