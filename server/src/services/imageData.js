const MAX_BYTES = 5 * 1024 * 1024;
const MIME_EXTENSIONS = Object.freeze({
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
});

class ImageValidationError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.name = 'ImageValidationError';
    this.statusCode = statusCode;
  }
}

// Pure, fail-closed parsing: there are no authorization decisions, network
// operations, filesystem writes or HTTP responses in this function.
function parseImageData(dataUrl) {
  if (typeof dataUrl !== 'string') {
    throw new ImageValidationError(400, 'Image data is required');
  }
  if (dataUrl.length > Math.ceil(MAX_BYTES / 3) * 4 + 100) {
    throw new ImageValidationError(413, 'Image must be smaller than 5 MB');
  }
  const match = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!match || match[0] !== dataUrl) {
    throw new ImageValidationError(415, 'Only JPEG, PNG, WebP and GIF images are supported');
  }
  const mimeType = match[1];
  const encoded = match[2];
  const buffer = Buffer.from(encoded, 'base64');
  if (!buffer.length || buffer.length > MAX_BYTES) {
    throw new ImageValidationError(413, 'Image must be smaller than 5 MB');
  }
  // Buffer.from tolerates malformed padding and noncanonical trailing bits.
  if (buffer.toString('base64') !== encoded) {
    throw new ImageValidationError(415, 'Invalid base64 image data');
  }
  const magicBytes = {
    'image/jpeg': buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255,
    'image/png': buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    'image/webp': buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP',
    'image/gif': ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii')),
  };
  if (!magicBytes[mimeType]) {
    throw new ImageValidationError(415, 'Image content does not match its declared format');
  }
  return { buffer, mimeType, extension: MIME_EXTENSIONS[mimeType] };
}

module.exports = { parseImageData, ImageValidationError };
