const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const env = require('../config/env');
const { getPublicUploadUrl, verifyPublicDelivery } = require('../services/publicImageDelivery');

const { parseImageData, ImageValidationError } = require('../services/imageData');

const uploadImage = async (req, res, next) => {
  try {
    const { buffer, mimeType, extension } = parseImageData(req.body?.dataUrl);
    const filename = `${crypto.randomBytes(18).toString('hex')}${extension}`;

    if (env.NODE_ENV === 'production') {
      if (!env.CLOUDINARY_CLOUD_NAME || !env.CLOUDINARY_API_KEY || !env.CLOUDINARY_API_SECRET) {
        return res.status(503).json({ success: false, message: 'Image storage is not configured' });
      }

      const form = new FormData();
      form.append('file', new Blob([buffer], { type: mimeType }), filename);
      form.append('public_id', filename.slice(0, -extension.length));
      form.append('folder', 'blog-platform');
      form.append('overwrite', 'false');
      // The upload endpoint authenticates the writer; the resulting asset is public.
      // No token-based or time-limited access rules for blog/profile images.
      form.append('access_control', JSON.stringify([{ access_type: 'anonymous' }]));

      const credentials = Buffer.from(`${env.CLOUDINARY_API_KEY}:${env.CLOUDINARY_API_SECRET}`).toString('base64');
      const uploadUrl = `https://api.cloudinary.com/v1_1/${env.CLOUDINARY_CLOUD_NAME}/image/upload`;
      const response = await fetch(uploadUrl, {
        method: 'POST',
        headers: { Authorization: `Basic ${credentials}` },
        body: form,
        redirect: 'error',
        signal: AbortSignal.timeout(30000),
      });

      const payload = await response.json().catch(() => null);
      if (!response.ok || typeof payload?.secure_url !== 'string') {
        // Never return provider response details or credentials to the caller.
        return res.status(502).json({ success: false, message: 'Image storage provider rejected the upload' });
      }

      const url = getPublicUploadUrl(payload, env.CLOUDINARY_CLOUD_NAME, filename.slice(0, -extension.length));
      if (!url) {
        return res.status(502).json({ success: false, message: 'Image storage returned an invalid or restricted asset URL' });
      }
      // Upload success alone does not prove anonymous CDN delivery. Do not save
      // a link that requires credentials, is restricted, or returns an error page.
      if (!await verifyPublicDelivery(url)) {
        return res.status(502).json({ success: false, message: 'Image uploaded but public delivery is unavailable. Check Cloudinary public access settings and retry.' });
      }

      return res.status(201).json({
        success: true,
        message: 'Image uploaded',
        data: { url, mimeType, size: buffer.length },
      });
    }

    // Local filesystem storage is retained for development and automated tests only.
    const uploadDirectory = path.resolve(env.UPLOAD_DIR);
    await fs.mkdir(uploadDirectory, { recursive: true, mode: 0o750 });
    await fs.writeFile(path.join(uploadDirectory, filename), buffer, { flag: 'wx', mode: 0o640 });
    return res.status(201).json({
      success: true,
      message: 'Image uploaded',
      data: { url: `/uploads/${filename}`, mimeType, size: buffer.length },
    });
  } catch (error) {
    if (error instanceof ImageValidationError) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      return res.status(504).json({ success: false, message: 'Image storage timed out. Please retry.' });
    }
    return next(error);
  }
};

module.exports = { uploadImage };
