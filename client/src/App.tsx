import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { CoursesPage } from './pages/CoursesPage';
import { CalendarPage } from './pages/CalendarPage';
import { CelebrationsPage } from './pages/CelebrationsPage';
import { MyReservationPage } from './pages/MyReservationPage';
import { StudentPortalPage } from './pages/StudentPortalPage';
import { AdminPage } from './pages/AdminPage';
import { ContactSection } from './components/ContactSection';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [pathname, hash]);
  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <div className="flex min-h-screen flex-col bg-[#FAF8F4] text-[#1F2726]">
        <Navbar />
        <main className="flex-1">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/talleres" element={<CoursesPage />} />
            <Route path="/calendario" element={<CalendarPage />} />
            <Route path="/celebraciones" element={<CelebrationsPage />} />
            <Route path="/mi-reserva" element={<MyReservationPage />} />
            <Route path="/portal-alumnas" element={<StudentPortalPage />} />
            <Route path="/contacto" element={<ContactSection />} />
            <Route path="/admin" element={<AdminPage />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  );
}

export default App;
