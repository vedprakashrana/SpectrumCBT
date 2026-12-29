require('dotenv').config();
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const UploadedImage = require('../models/UploadedImage');
const Question = require('../models/Question');
const Test = require('../models/Test');
const TestSeries = require('../models/TestSeries');
const {
  CLOUDINARY_FOLDERS,
  isCloudinaryConfigured,
  uploadBufferToCloudinary,
} = require('../utils/cloudinary');

const isDryRun = process.argv.includes('--dry-run');

async function runMigration() {
  if (!isCloudinaryConfigured()) {
    console.error(
      'ERROR: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET must be set.'
    );
    process.exit(1);
  }

  await connectDB();

  const docs = await UploadedImage.find().lean();
  console.log(
    `[Migration] Found ${docs.length} document(s) in uploadedimages. Mode: ${
      isDryRun ? 'DRY RUN (no changes will be written)' : 'LIVE'
    }`
  );

  const urlMapping = new Map();
  let migrated = 0;
  let skipped = 0;
  let failed = 0;

  for (const doc of docs) {
    const filename = String(doc.filename || '').trim();
    const idStr = String(doc._id);
    const rawData = doc.data?.buffer ? Buffer.from(doc.data.buffer) : Buffer.isBuffer(doc.data) ? doc.data : null;

    if (!rawData || rawData.length === 0) {
      skipped += 1;
      console.warn(`  [SKIP] _id=${idStr} filename=${filename} (empty binary data)`);
      continue;
    }

    const baseName = path.parse(filename || idStr).name.replace(/[^a-zA-Z0-9_-]/g, '_');
    const publicId = `${baseName}_${idStr.slice(-6)}`;

    if (isDryRun) {
      const simulatedUrl = `https://res.cloudinary.com/<cloud>/image/upload/${CLOUDINARY_FOLDERS.MIGRATED}/${publicId}`;
      if (filename) {
        urlMapping.set(`/uploads/questions/${filename}`, simulatedUrl);
        urlMapping.set(filename, simulatedUrl);
      }
      urlMapping.set(idStr, simulatedUrl);
      migrated += 1;
      console.log(`  [DRY-RUN] Would upload ${filename || idStr} -> ${CLOUDINARY_FOLDERS.MIGRATED}/${publicId}`);
      continue;
    }

    try {
      const uploaded = await uploadBufferToCloudinary(rawData, CLOUDINARY_FOLDERS.MIGRATED, {
        public_id: publicId,
        overwrite: false,
        unique_filename: false,
      });
      if (filename) {
        urlMapping.set(`/uploads/questions/${filename}`, uploaded.secure_url);
        urlMapping.set(filename, uploaded.secure_url);
      }
      urlMapping.set(idStr, uploaded.secure_url);
      migrated += 1;
      console.log(`  [OK] ${filename || idStr} -> ${uploaded.secure_url}`);
    } catch (err) {
      failed += 1;
      console.error(`  [FAIL] ${filename || idStr}: ${err.message}`);
    }
  }

  const resolveMappedUrl = (val) => {
    if (!val || typeof val !== 'string') return null;
    const trimmed = val.trim();
    if (!trimmed || trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return null;
    }
    if (urlMapping.has(trimmed)) return urlMapping.get(trimmed);
    const basename = trimmed.split('/').pop();
    if (basename && urlMapping.has(basename)) return urlMapping.get(basename);
    return null;
  };

  let questionsUpdated = 0;
  let testsUpdated = 0;
  let seriesUpdated = 0;

  if (urlMapping.size > 0) {
    // 1. Update Questions (questionImageUrl, solutionImageUrl, optionImages, imageUrl)
    const questions = await Question.collection.find({}).toArray();
    for (const q of questions) {
      const setPayload = {};
      const nextQImg = resolveMappedUrl(q.questionImageUrl);
      if (nextQImg) setPayload.questionImageUrl = nextQImg;

      const nextSImg = resolveMappedUrl(q.solutionImageUrl);
      if (nextSImg) setPayload.solutionImageUrl = nextSImg;

      const nextLegacyImg = resolveMappedUrl(q.imageUrl);
      if (nextLegacyImg) setPayload.imageUrl = nextLegacyImg;

      if (Array.isArray(q.optionImages) && q.optionImages.length > 0) {
        let optChanged = false;
        const nextOpts = q.optionImages.map((img) => {
          const mapped = resolveMappedUrl(img);
          if (mapped) {
            optChanged = true;
            return mapped;
          }
          return img;
        });
        if (optChanged) setPayload.optionImages = nextOpts;
      }

      if (Object.keys(setPayload).length > 0) {
        questionsUpdated += 1;
        if (!isDryRun) {
          await Question.collection.updateOne({ _id: q._id }, { $set: setPayload });
        }
      }
    }

    // 2. Update Tests (thumbnailUrl, imageUrl if present)
    const tests = await Test.collection.find({}).toArray();
    for (const t of tests) {
      const setPayload = {};
      const nextThumb = resolveMappedUrl(t.thumbnailUrl);
      if (nextThumb) setPayload.thumbnailUrl = nextThumb;
      const nextImg = resolveMappedUrl(t.imageUrl);
      if (nextImg) setPayload.imageUrl = nextImg;

      if (Object.keys(setPayload).length > 0) {
        testsUpdated += 1;
        if (!isDryRun) {
          await Test.collection.updateOne({ _id: t._id }, { $set: setPayload });
        }
      }
    }

    // 3. Update TestSeries (thumbnailUrl)
    const seriesList = await TestSeries.collection.find({}).toArray();
    for (const s of seriesList) {
      const setPayload = {};
      const nextThumb = resolveMappedUrl(s.thumbnailUrl);
      if (nextThumb) setPayload.thumbnailUrl = nextThumb;

      if (Object.keys(setPayload).length > 0) {
        seriesUpdated += 1;
        if (!isDryRun) {
          await TestSeries.collection.updateOne({ _id: s._id }, { $set: setPayload });
        }
      }
    }
  }

  console.log('\n--- Migration Summary ---');
  console.log(`Mode:             ${isDryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Images migrated:  ${migrated}`);
  console.log(`Images skipped:   ${skipped}`);
  console.log(`Images failed:    ${failed}`);
  console.log(`Questions updated:${questionsUpdated}`);
  console.log(`Tests updated:    ${testsUpdated}`);
  console.log(`Series updated:   ${seriesUpdated}`);
  console.log('Note: uploadedimages collection was preserved (not dropped).');

  await mongoose.disconnect();
}

runMigration().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
