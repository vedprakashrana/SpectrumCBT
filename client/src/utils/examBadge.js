export function getExamLabel(exam) {
  if (exam === 'JEE_MAIN') return 'JEE Main';
  if (exam === 'JEE_ADVANCED') return 'JEE Advanced';
  if (exam === 'NEET') return 'NEET';
  return exam || 'JEE Main';
}

export function getExamBadgeClass(exam) {
  if (exam === 'JEE_ADVANCED') {
    return 'bg-purple-50 text-purple-700 ring-1 ring-inset ring-purple-200';
  }
  if (exam === 'NEET') {
    return 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200';
  }
  return 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200';
}
