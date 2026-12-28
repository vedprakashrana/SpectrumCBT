/**
 * Classifies a Test document into its live student-facing lifecycle state
 * using the exact same rules for both Admin Dashboard and Student Test Series.
 */
function classifyTestStatus(test, now = new Date()) {
  if (!test) return 'draft';
  if (test.status === 'draft') return 'draft';
  if (test.status === 'archived') return 'completed';

  const start = test.startTime ? new Date(test.startTime) : null;
  const end = test.endTime ? new Date(test.endTime) : null;

  if (end && end < now) return 'completed';
  if (start && start > now) return 'upcoming';
  return 'live';
}

module.exports = { classifyTestStatus };
