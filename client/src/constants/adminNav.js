import {
  LayoutDashboard,
  PlusCircle,
  FileSpreadsheet,
  FileUp,
  Database,
  FileCheck2,
  BookOpen,
} from 'lucide-react';

export const ADMIN_NAV_ITEMS = [
  { label: 'Overview', path: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Create Test', path: '/admin/create-test', icon: PlusCircle },
  { label: 'JSON Importer', path: '/admin/json-importer', icon: FileSpreadsheet },
  { label: 'Import PDF', path: '/admin/import-pdf', icon: FileUp },
  { label: 'Question Bank', path: '/admin/questions', icon: Database },
  { label: 'Test Manager', path: '/admin/tests', icon: FileCheck2 },
  { label: 'Notes Manager', path: '/admin/notes', icon: BookOpen },
];
