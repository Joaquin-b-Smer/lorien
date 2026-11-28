import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Calendar, Menu, ShieldCheck, Sparkles, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';

const navLinks = [
  { to: '/', label: 'Inicio', centeredTwoLine: false },
  { to: '/talleres', label: 'Talleres y Seminarios', centeredTwoLine: true },
  { to: '/calendario', label: 'Calendario', centeredTwoLine: false },
  { to: '/celebraciones', label: 'Celebraciones', centeredTwoLine: false },
  { to: '/portal-alumnas', label: 'Portal Alumnas', centeredTwoLine: true },
  { to: '/mi-reserva', label: 'Mi Reserva', centeredTwoLine: true },
  { to: '/contacto', label: 'Contacto', centeredTwoLine: false },
];

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="no-print sticky top-0 z-40 border-b border-[#E6DFD5]/80 bg-[#FAF8F4]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <Link to="/" className="focus:outline-none">
          <BrandLogo size="md" />
        </Link>

        <nav className="hidden items-center gap-1 lg:flex">
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                  item.centeredTwoLine ? 'text-center leading-tight ' : ''
                }${
                  isActive
                    ? 'bg-[#E2F2EE] text-[#1F2726]'
                    : 'text-[#4A5755] hover:bg-[#F2EEE7] hover:text-[#1F2726]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <Link
            to="/admin"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DFDDD6] bg-white px-3.5 py-2 text-xs font-medium text-[#4A5755] transition hover:border-[#A4D3C9] hover:text-[#1F2726]"
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[#5B8C83]" />
            Admin
          </Link>
          <Link
            to="/talleres"
            className="inline-flex items-center gap-2 rounded-full bg-[#1F2726] px-5 py-2.5 text-sm font-medium text-[#FAF8F4] shadow-sm transition hover:bg-[#324240]"
          >
            <Sparkles className="h-4 w-4 text-[#C9E6E0]" />
            Inscribirme
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          className="inline-flex items-center justify-center rounded-full border border-[#E6DFD5] bg-white p-2.5 text-[#1F2726] lg:hidden"
          aria-label="Abrir menú"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-[#E6DFD5] bg-[#FAF8F4] px-4 pb-6 pt-3 lg:hidden">
          <div className="flex flex-col gap-1.5">
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-4 py-3 text-sm font-medium ${
                    isActive ? 'bg-[#E2F2EE] text-[#1F2726]' : 'text-[#4A5755] hover:bg-[#F2EEE7]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#E6DFD5] pt-4">
              <Link
                to="/calendario"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-[#DFDDD6] bg-white px-4 py-2.5 text-xs font-medium text-[#1F2726]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#5B8C83]" />
                Ver fechas
              </Link>
              <Link
                to="/admin"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1F2726] px-4 py-2.5 text-xs font-medium text-white"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-[#C9E6E0]" />
                Panel Admin
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
