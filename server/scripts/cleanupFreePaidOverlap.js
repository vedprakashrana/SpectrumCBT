require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const TestSeries = require('../models/TestSeries');
const Test = require('../models/Test');
const { isPaidSeries } = require('../utils/testSeriesSync');

const isDryRun = process.argv.includes('--dry-run');

async function runCleanup() {
  await connectDB();

  const [allSeries, allTests] = await Promise.all([
    TestSeries.find().sort({ createdAt: 1 }),
    Test.find().select('_id title exam').lean(),
  ]);

  const testTitleMap = new Map(allTests.map((t) => [String(t._id), t.title]));
  const paidSeries = allSeries.filter((s) => isPaidSeries(s));
  const freeSeries = allSeries.filter((s) => !isPaidSeries(s));

  const paidTestIdSet = new Set();
  for (const ps of paidSeries) {
    for (const tid of ps.testIds || []) {
      paidTestIdSet.add(String(tid));
    }
  }

  console.log(
    `[Audit] Scanned ${allSeries.length} playlists (${paidSeries.length} PAID, ${freeSeries.length} FREE). Mode: ${
      isDryRun ? 'DRY RUN (no changes written)' : 'LIVE'
    }`
  );

  let freeSeriesUpdated = 0;
  let removalsCount = 0;
  const overlappingIds = new Set();

  for (const fs of freeSeries) {
    const before = (fs.testIds || []).map((id) => String(id));
    const removedHere = before.filter((id) => paidTestIdSet.has(id));
    if (removedHere.length === 0) continue;

    freeSeriesUpdated += 1;
    removalsCount += removedHere.length;
    for (const id of removedHere) {
      overlappingIds.add(id);
      const tTitle = testTitleMap.get(id) || 'Unknown Test';
      console.log(
        `  [${isDryRun ? 'WOULD REMOVE' : 'REMOVED'}] testId=${id} ("${tTitle}") from FREE playlist "${fs.title}" (${fs._id})`
      );
    }

    if (!isDryRun) {
      const keptIds = fs.testIds.filter((id) => !paidTestIdSet.has(String(id)));
      fs.testIds = keptIds;
      await fs.save();
    }
  }

  console.log('\n--- Free/Paid Overlap Cleanup Summary ---');
  console.log(`Mode:                   ${isDryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Total playlists:        ${allSeries.length}`);
  console.log(`PAID playlists:         ${paidSeries.length}`);
  console.log(`FREE playlists:         ${freeSeries.length}`);
  console.log(`Overlapping testIds:    ${overlappingIds.size}`);
  console.log(`FREE playlists updated: ${freeSeriesUpdated}`);
  console.log(`Total entries removed:  ${removalsCount}`);

  await mongoose.disconnect();
}

runCleanup().catch((err) => {
  console.error('Cleanup failed:', err);
  process.exit(1);
});
