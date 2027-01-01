import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute, PublicOnlyRoute } from './components/ProtectedRoute';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AdminDashboard from './pages/AdminDashboard';
import AdminCreateTest from './pages/AdminCreateTest';
import AdminPyqImporter from './pages/AdminPyqImporter';
import AdminImportPdf from './pages/AdminImportPdf';
import AdminTestReview from './pages/AdminTestReview';
import AdminQuestions from './pages/AdminQuestions';
import AdminTests from './pages/AdminTests';
import AdminNotes from './pages/AdminNotes';
import StudentDashboard from './pages/StudentDashboard';
import StudentTests from './pages/StudentTests';
import StudentNotes from './pages/StudentNotes';
import StudentPractice from './pages/StudentPractice';
import StudentResultsList from './pages/StudentResultsList';
import StudentResult from './pages/StudentResult';
import ExamInterface from './pages/ExamInterface';
import ExamInstructions from './pages/ExamInstructions';

function RootRedirect() {
  const { user, loading } = useAuth();

  if (loading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Navigate
      to={user.role === 'admin' ? '/admin/dashboard' : '/student/dashboard'}
      replace
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<RootRedirect />} />

          <Route element={<PublicOnlyRoute />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/create-test" element={<AdminCreateTest />} />
            <Route path="/admin/create-test/:testId" element={<AdminCreateTest />} />
            <Route path="/admin/pyq-importer" element={<AdminPyqImporter />} />
            <Route path="/admin/json-importer" element={<AdminPyqImporter />} />
            <Route path="/admin/ai-generator" element={<Navigate to="/admin/json-importer" replace />} />
            <Route path="/admin/import-pdf" element={<AdminImportPdf />} />
            <Route path="/admin/questions" element={<AdminQuestions />} />
            <Route path="/admin/question-bank" element={<AdminQuestions />} />
            <Route path="/admin/tests" element={<AdminTests />} />
            <Route path="/admin/tests/:testId/review" element={<AdminTestReview />} />
            <Route path="/admin/notes" element={<AdminNotes />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={['student', 'admin']} />}>
            <Route path="/student/dashboard" element={<StudentDashboard />} />
            <Route path="/student/tests" element={<StudentTests />} />
            <Route path="/student/notes" element={<StudentNotes />} />
            <Route path="/student/practice" element={<StudentPractice />} />
            <Route path="/student/results" element={<StudentResultsList />} />
            <Route path="/student/results/:attemptId" element={<StudentResult />} />
            <Route path="/exam/:testId/instructions" element={<ExamInstructions />} />
            <Route path="/exam/:testId" element={<ExamInterface />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
