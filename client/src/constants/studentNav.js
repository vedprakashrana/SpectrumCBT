import {
  LayoutDashboard,
  ClipboardList,
  BookOpen,
  Sliders,
  BarChart3,
} from 'lucide-react';

export const STUDENT_NAV_ITEMS = [
  { label: 'Dashboard', path: '/student/dashboard', icon: LayoutDashboard },
  { label: 'My Test Series', path: '/student/tests', icon: ClipboardList },
  { label: 'Notes', path: '/student/notes', icon: BookOpen },
  { label: 'Custom Practice', path: '/student/practice', icon: Sliders },
  { label: 'My Results', path: '/student/results', icon: BarChart3 },
];
