const StudentEntitlement = require('../models/StudentEntitlement');
const PracticeEntitlement = require('../models/PracticeEntitlement');
const PracticeBuilderConfig = require('../models/PracticeBuilderConfig');
const PaymentOrder = require('../models/PaymentOrder');
const Enrollment = require('../models/Enrollment');
const TestSeries = require('../models/TestSeries');
const NoteEnrollment = require('../models/NoteEnrollment');

async function getPracticeConfig() {
  let cfg = await PracticeBuilderConfig.findOne({ key: 'default' });
  if (!cfg) {
    cfg = await PracticeBuilderConfig.create({
      key: 'default',
      priceInr: 99,
      dailyTestLimit: 10,
      isEnabled: true,
    });
  }
  return cfg;
}

function resolveActivePricing(cfg, now = new Date()) {
  const priceInr = Number(cfg?.priceInr || 99);
  const rawEndsAt = cfg?.offerEndsAt ? new Date(cfg.offerEndsAt) : null;
  const isOfferExpired = Boolean(rawEndsAt && rawEndsAt <= now);

  const rawCompare =
    cfg?.compareAtPriceInr !== null && cfg?.compareAtPriceInr !== undefined
      ? Number(cfg.compareAtPriceInr)
      : null;

  const compareAtPriceInr =
    !isOfferExpired && rawCompare && Number.isFinite(rawCompare) && rawCompare > priceInr
      ? rawCompare
      : null;

  const offerLabel = !isOfferExpired ? String(cfg?.offerLabel || '').trim() : '';
  const offerEndsAt = !isOfferExpired && rawEndsAt ? rawEndsAt : null;
  const offerActive = Boolean(offerLabel || compareAtPriceInr);

  return {
    priceInr,
    compareAtPriceInr,
    offerLabel,
    offerEndsAt,
    offerActive,
  };
}

/**
 * Resolves effective granular entitlements for a user by merging:
 * 1) Verified Razorpay purchases / enrollments
 * 2) Admin-controlled StudentEntitlement grants / overrides (with expiry & revocation)
 */
async function resolveUserEntitlements(user) {
  if (!user) {
    return {
      isPremium: false,
      activePlan: 'Free',
      practicePriceInr: 99,
      capabilities: {
        customPractice: false,
        paidNotes: false,
        hasAnyPaidNotes: false,
        paidNotePlaylistIds: [],
        paidTestSeries: false,
        hasAnyPaidTestSeries: false,
        paidTestSeriesIds: [],
      },
      source: 'none',
      sources: [],
      expiresAt: null,
      adminGrantStatus: 'none',
      adminGrant: null,
    };
  }

  const cfg = await getPracticeConfig();
  const pricing = resolveActivePricing(cfg);
  const practicePriceInr = pricing.priceInr;

  if (user.role === 'admin') {
    return {
      isPremium: true,
      activePlan: 'Admin',
      practicePriceInr,
      practicePricing: pricing,
      capabilities: {
        customPractice: true,
        paidNotes: true,
        hasAnyPaidNotes: true,
        paidNotePlaylistIds: [],
        paidTestSeries: true,
        hasAnyPaidTestSeries: true,
        paidTestSeriesIds: [],
      },
      source: 'admin_grant',
      sources: ['admin_grant'],
      expiresAt: null,
      adminGrantStatus: 'active',
      adminGrant: null,
    };
  }

  const now = new Date();
  const [
    studentEnt,
    practiceEnt,
    paidOrders,
    seriesEnrolls,
    paidSeriesDocs,
    noteEnrolls,
  ] = await Promise.all([
    StudentEntitlement.findOne({ userId: user._id }).lean(),
    PracticeEntitlement.findOne({ userId: user._id, status: 'active' }).lean(),
    PaymentOrder.find({
      userId: user._id,
      status: { $in: ['PAID', 'APPROVED'] },
    })
      .select('purchaseType seriesId notePlaylistId amount method createdAt')
      .lean(),
    Enrollment.find({
      userId: user._id,
      paymentStatus: { $in: ['PAID', 'ADMIN_GRANTED'] },
    })
      .select('seriesId')
      .lean(),
    TestSeries.find({
      accessType: 'PAID',
      enrolledUsers: user._id,
    })
      .select('_id')
      .lean(),
    NoteEnrollment.find({
      studentId: user._id,
      status: 'enrolled',
    })
      .populate('playlistId', 'accessType')
      .lean(),
  ]);

  const isExpired = Boolean(
    studentEnt &&
      studentEnt.status === 'active' &&
      studentEnt.expiresAt &&
      new Date(studentEnt.expiresAt) <= now
  );
  const isRevoked = Boolean(studentEnt && studentEnt.status === 'revoked');
  const adminGrantActive = Boolean(
    studentEnt && studentEnt.status === 'active' && !isExpired
  );

  // Razorpay / verified purchase capabilities
  const razorpayCustomPractice =
    Boolean(practiceEnt) ||
    paidOrders.some((o) => o.purchaseType === 'PRACTICE_BUILDER');

  const purchasedNotePlaylistIdSet = new Set();
  for (const ne of noteEnrolls) {
    if (ne.playlistId && ne.playlistId.accessType === 'paid') {
      purchasedNotePlaylistIdSet.add(String(ne.playlistId._id || ne.playlistId));
    }
  }
  for (const po of paidOrders) {
    if (po.notePlaylistId) {
      purchasedNotePlaylistIdSet.add(String(po.notePlaylistId));
    }
  }

  const purchasedTestSeriesIdSet = new Set();
  for (const se of seriesEnrolls) {
    if (se.seriesId) purchasedTestSeriesIdSet.add(String(se.seriesId));
  }
  for (const ts of paidSeriesDocs) {
    purchasedTestSeriesIdSet.add(String(ts._id));
  }
  for (const po of paidOrders) {
    if (po.seriesId) purchasedTestSeriesIdSet.add(String(po.seriesId));
  }

  // Merge Admin grant capabilities
  const adminNoteIds = adminGrantActive
    ? (studentEnt.paidNotePlaylistIds || []).map((id) => String(id))
    : [];
  const adminSeriesIds = adminGrantActive
    ? (studentEnt.paidTestSeriesIds || []).map((id) => String(id))
    : [];

  const paidNotePlaylistIds = Array.from(
    new Set([...purchasedNotePlaylistIdSet, ...adminNoteIds])
  );
  const paidTestSeriesIds = Array.from(
    new Set([...purchasedTestSeriesIdSet, ...adminSeriesIds])
  );

  const customPractice = Boolean(
    razorpayCustomPractice || (adminGrantActive && studentEnt.customPractice)
  );
  const paidNotesAll = Boolean(adminGrantActive && studentEnt.paidNotes);
  const paidTestSeriesAll = Boolean(adminGrantActive && studentEnt.paidTestSeries);

  const hasAnyPaidNotes = Boolean(paidNotesAll || paidNotePlaylistIds.length > 0);
  const hasAnyPaidTestSeries = Boolean(
    paidTestSeriesAll || paidTestSeriesIds.length > 0
  );

  const isPremium = Boolean(customPractice);

  const hasRazorpayPurchase = Boolean(
    razorpayCustomPractice ||
      purchasedNotePlaylistIdSet.size > 0 ||
      purchasedTestSeriesIdSet.size > 0
  );
  const hasAdminCapability = Boolean(
    adminGrantActive &&
      (studentEnt.customPractice ||
        studentEnt.paidNotes ||
        studentEnt.paidTestSeries ||
        adminNoteIds.length > 0 ||
        adminSeriesIds.length > 0)
  );

  const sources = [];
  if (hasAdminCapability) sources.push('admin_grant');
  if (hasRazorpayPurchase) sources.push('razorpay');

  const source =
    sources.length === 0 ? 'none' : sources[0];

  const activePlan = isPremium
    ? 'Premium'
    : hasAnyPaidNotes || hasAnyPaidTestSeries
      ? 'Enrolled'
      : 'Free';

  return {
    isPremium,
    activePlan,
    practicePriceInr,
    practicePricing: pricing,
    capabilities: {
      customPractice,
      paidNotes: paidNotesAll,
      hasAnyPaidNotes,
      paidNotePlaylistIds,
      paidTestSeries: paidTestSeriesAll,
      hasAnyPaidTestSeries,
      paidTestSeriesIds,
    },
    source,
    sources,
    expiresAt: adminGrantActive && studentEnt?.expiresAt ? studentEnt.expiresAt : null,
    adminGrantStatus: isRevoked
      ? 'revoked'
      : isExpired
        ? 'expired'
        : adminGrantActive
          ? 'active'
          : 'none',
    adminGrant: studentEnt
      ? {
          customPractice: Boolean(studentEnt.customPractice),
          paidNotes: Boolean(studentEnt.paidNotes),
          paidNotePlaylistIds: (studentEnt.paidNotePlaylistIds || []).map((id) =>
            String(id)
          ),
          paidTestSeries: Boolean(studentEnt.paidTestSeries),
          paidTestSeriesIds: (studentEnt.paidTestSeriesIds || []).map((id) =>
            String(id)
          ),
          expiresAt: studentEnt.expiresAt || null,
          source: studentEnt.source || 'admin_grant',
          status: studentEnt.status || 'active',
          notes: studentEnt.notes || '',
          grantedAt: studentEnt.grantedAt || null,
          revokedAt: studentEnt.revokedAt || null,
        }
      : null,
  };
}

function canAccessPaidNotePlaylist(entitlements, playlistId) {
  if (!entitlements) return false;
  if (entitlements.capabilities?.paidNotes) return true;
  if (!playlistId) return false;
  return (entitlements.capabilities?.paidNotePlaylistIds || []).includes(
    String(playlistId)
  );
}

function canAccessPaidTestSeries(entitlements, seriesId) {
  if (!entitlements) return false;
  if (entitlements.capabilities?.paidTestSeries) return true;
  if (!seriesId) return false;
  return (entitlements.capabilities?.paidTestSeriesIds || []).includes(
    String(seriesId)
  );
}

module.exports = {
  getPracticeConfig,
  resolveActivePricing,
  resolveUserEntitlements,
  canAccessPaidNotePlaylist,
  canAccessPaidTestSeries,
};
