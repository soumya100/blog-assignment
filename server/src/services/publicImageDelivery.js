const https = require('node:https');
const CDN = 'https://res.cloudinary.com';
const allowedFormats = new Set(['jpg','jpeg','png','webp','gif']);
const publicMime = /^image\/(?:jpeg|png|webp|gif)(?:\s*;|$)/i;
const publicPath = /^https:\/\/res\.cloudinary\.com\/([A-Za-z0-9_-]{1,128})\/image\/upload\/v([0-9]+)\/(blog-platform\/)?([a-f0-9]{36})\.(jpg|jpeg|png|webp|gif)$/;

// The asset name comes from our random ID, never from an arbitrary provider URL.
function getPublicUploadUrl(payload, cloud, expectedId) {
  if (!payload || payload.type !== 'upload' || payload.resource_type !== 'image' ||
      typeof cloud !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(cloud) ||
      typeof expectedId !== 'string' || !/^[a-f0-9]{36}$/.test(expectedId) ||
      !Number.isSafeInteger(payload.version) || payload.version <= 0 ||
      !allowedFormats.has(payload.format)) return null;
  const folder = payload.public_id === 'blog-platform/' + expectedId ? 'blog-platform/' : '';
  if (payload.public_id !== folder + expectedId) return null;
  const url = CDN + '/' + cloud + '/image/upload/v' + payload.version + '/' + folder + expectedId + '.' + payload.format;
  return payload.secure_url === url ? url : null;
}

async function verifyPublicDelivery(url) {
  // Do not give the URL (or any network-provided hostname) to a request API.
  // Build the origin-form path exclusively from validated, encoded segments.
  const match = typeof url === 'string' && publicPath.exec(url);
  if (!match || match[0] !== url) return false;
  const [, cloud, version, folder, id, format] = match;
  const path = '/' + encodeURIComponent(cloud) + '/image/upload/v' +
    encodeURIComponent(version) + '/' + (folder ? 'blog-platform/' : '') +
    encodeURIComponent(id) + '.' + encodeURIComponent(format);
  return new Promise(resolve => {
    try {
      const request = https.request({
        protocol: 'https:',
        hostname: 'res.cloudinary.com',
        port: 443,
        path,
        method: 'GET',
        headers: { Range: 'bytes=0-31', Accept: 'image/*' },
        signal: AbortSignal.timeout(8000),
        agent: false,
      }, response => {
        // Node HTTPS does not follow redirects. Destroy the stream immediately
        // after checking headers, even if the CDN ignores the Range header.
        const accessible = (response.statusCode === 200 || response.statusCode === 206) &&
          publicMime.test(response.headers['content-type'] || '');
        response.on('error', () => resolve(false));
        resolve(accessible);
        response.destroy();
      });
      request.on('error', () => resolve(false));
      request.end();
    } catch {
      resolve(false);
    }
  });
}
module.exports = { getPublicUploadUrl, verifyPublicDelivery };
