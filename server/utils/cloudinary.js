const cloudinary = require('cloudinary').v2;

const CLOUDINARY_FOLDERS = {
  THUMBNAILS: 'spectrum-cbt/thumbnails',
  QUESTIONS: 'spectrum-cbt/questions',
  PAYMENT_PROOFS: 'spectrum-cbt/payment-proofs',
  MIGRATED: 'spectrum-cbt/migrated',
};

function getCloudinaryCredentials() {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }
  if (process.env.CLOUDINARY_URL) {
    const match = process.env.CLOUDINARY_URL.match(/^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/);
    if (match) {
      return { apiKey: match[1], apiSecret: match[2], cloudName: match[3] };
    }
  }
  return null;
}

function isCloudinaryConfigured() {
  return Boolean(getCloudinaryCredentials());
}

function warnIfCloudinaryMissing() {
  if (!isCloudinaryConfigured()) {
    console.warn(
      '[Cloudinary] WARNING: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, or CLOUDINARY_API_SECRET is missing. Image uploads will fail with 500 instead of falling back to MongoDB/disk.'
    );
  }
}

function configureCloudinary() {
  const creds = getCloudinaryCredentials();
  if (!creds) {
    const err = new Error(
      'Cloudinary is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
    );
    err.status = 500;
    throw err;
  }
  cloudinary.config({
    cloud_name: creds.cloudName,
    api_key: creds.apiKey,
    api_secret: creds.apiSecret,
    secure: true,
  });
  return cloudinary;
}

function resolveCloudinaryFolder(folderKey) {
  const normalized = String(folderKey || '').trim().toLowerCase();
  if (normalized === 'thumbnails' || normalized === 'spectrum-cbt/thumbnails') {
    return CLOUDINARY_FOLDERS.THUMBNAILS;
  }
  if (normalized === 'payment-proofs' || normalized === 'spectrum-cbt/payment-proofs') {
    return CLOUDINARY_FOLDERS.PAYMENT_PROOFS;
  }
  if (normalized === 'migrated' || normalized === 'spectrum-cbt/migrated') {
    return CLOUDINARY_FOLDERS.MIGRATED;
  }
  return CLOUDINARY_FOLDERS.QUESTIONS;
}

/**
 * Uploads a Buffer (or Multer file object) to Cloudinary via upload_stream.
 * Returns { secure_url, public_id }.
 */
async function uploadBufferToCloudinary(
  bufferOrFile,
  folder = CLOUDINARY_FOLDERS.QUESTIONS,
  options = {}
) {
  const client = configureCloudinary();
  const buffer = Buffer.isBuffer(bufferOrFile) ? bufferOrFile : bufferOrFile?.buffer;
  if (!buffer || buffer.length === 0) {
    const err = new Error('Empty image buffer provided for upload');
    err.status = 400;
    throw err;
  }

  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        ...options,
      },
      (error, result) => {
        if (error || !result?.secure_url) {
          const err = new Error(error?.message || 'Cloudinary upload failed');
          err.status = 500;
          return reject(err);
        }
        return resolve({
          secure_url: result.secure_url,
          public_id: result.public_id,
        });
      }
    );
    stream.end(buffer);
  });
}

module.exports = {
  CLOUDINARY_FOLDERS,
  isCloudinaryConfigured,
  warnIfCloudinaryMissing,
  resolveCloudinaryFolder,
  uploadBufferToCloudinary,
};
