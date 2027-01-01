// Shared by the browser and the Pages Function. Only canonical API bases are accepted.
(() => {
  function publicBase(base) {
    if (typeof base !== 'string' || base.length > 512) return false;
    let url;
    try { url = new URL(base); } catch { return false; }
    const {hostname,origin,pathname}=url;
    if (url.protocol !== 'https:' || !['','8443','2053','2083','2087','2096'].includes(url.port) ||
        origin+(pathname==='/'?'':pathname) !== base) return false;
    const labels=hostname.split('.');
    if (labels.length<2 || hostname.length>253 ||
        !labels.every(v=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(v)) ||
        !/^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/.test(labels.at(-1))) return false;
    if (/(^|\.)(localhost|local|lan|home|arpa|internal|example|invalid|test|onion|gouzikit\.com|example\.(com|net|org)|localdomain|nip\.io|sslip\.io|lvh\.me)$/.test(hostname)) return false;
    return pathname==='/' || pathname.slice(1).split('/').every(v=>/^[a-zA-Z0-9_~-][a-zA-Z0-9_.~-]*$/.test(v));
  }
  const modelId=id=>typeof id==='string' && id.trim()===id && id.length>0 && id.length<=180 &&
    !/[\x00-\x1f\x7f-\x9f<>\u2028-\u202e\u2066-\u2069]/u.test(id);
  globalThis.GouziRelayPolicy=Object.freeze({publicBase,modelId});
})();
