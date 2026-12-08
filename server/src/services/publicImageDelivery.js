const CDN = 'https://res.cloudinary.com';
const allowedFormats = new Set(['jpg','jpeg','png','webp','gif']);
const publicMime = /^image\/(?:jpeg|png|webp|gif)(?:\s*;|$)/i;

// Construct the original delivery URL from the expected randomly assigned
// asset ID. Fixed-folder and dynamic-folder Cloudinary environments differ.
function getPublicUploadUrl(payload, cloud, expectedId) {
  if (!payload || payload.type !== 'upload' || payload.resource_type !== 'image' ||
      !/^[A-Za-z0-9_-]{1,128}$/.test(cloud) || !/^[a-f0-9]{36}$/.test(expectedId) ||
      !Number.isSafeInteger(payload.version) || payload.version <= 0 ||
      !allowedFormats.has(payload.format) ||
      ![expectedId, 'blog-platform/' + expectedId].includes(payload.public_id)) return null;
  const url = CDN + '/' + cloud + '/image/upload/v' + payload.version + '/' + payload.public_id + '.' + payload.format;
  // Reject signed, expiring, transformed, foreign or unexpected URLs.
  return payload.secure_url === url ? url : null;
}

async function verifyPublicDelivery(url) {
  // Defensive fixed-host restriction, independent of the provider response.
  // No redirects, cookies, authentication headers, or user-controlled hosts.
  if (typeof url !== 'string' || !/^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]{1,128}\/image\/upload\/v[0-9]+\/(?:blog-platform\/)?[a-f0-9]{36}\.(?:jpg|jpeg|png|webp|gif)$/.test(url)) return false;
  let response;
  try {
    response = await fetch(url, {
      method: 'GET',
      headers: { Range: 'bytes=0-31', Accept: 'image/*' },
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    return (response.status === 200 || response.status === 206) &&
      publicMime.test(response.headers.get('content-type') || '');
  } catch {
    return false;
  } finally {
    // Do not download the entire file if the CDN ignores Range.
    try { await response?.body?.cancel(); } catch { /* already closed */ }
  }
}
module.exports = { getPublicUploadUrl, verifyPublicDelivery };
