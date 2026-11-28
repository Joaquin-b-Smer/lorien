import { FormEvent, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Instagram, Mail, MapPin } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { api } from '../lib/api';

export function Footer() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [feedback, setFeedback] = useState('');

  async function handleSubscribe(e: FormEvent) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus('loading');
    setFeedback('');
    try {
      const res = await api.subscribeNewsletter(email.trim());
      setStatus('success');
      setFeedback(res.message);
      setEmail('');
    } catch (err) {
      setStatus('error');
      setFeedback(err instanceof Error ? err.message : 'No pudimos registrar tu email.');
    }
  }

  return (
    <footer className="no-print border-t border-[#E6DFD5] bg-[#1F2726] text-[#E6ECEA]">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4 space-y-5">
            <BrandLogo size="md" dark />
            <p className="text-sm leading-relaxed text-[#B9C7C4]">
              Atelier de cerámica artesanal en Capital Federal, Buenos Aires. Creamos espacios de
              encuentro alrededor del barro, el esmalte celadón y el oficio contemporáneo.
            </p>
            <div className="space-y-2.5 text-sm text-[#D1DCDA]">
              <p>
                <a
                  href="https://maps.app.goo.gl/v2w8oMdg23PoJd9w9?g_st=ic"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 transition hover:text-white hover:underline underline-offset-2"
                >
                  <MapPin className="h-4 w-4 text-[#C9E6E0] shrink-0" />
                  Ballivian 2329
                </a>
              </p>
              <p className="flex items-center gap-2.5">
                <Clock className="h-4 w-4 text-[#C9E6E0] shrink-0" />
                Lunes a Sábados de 9:00 a 21:00 hs
              </p>
              <p>
                <a
                  href="https://www.instagram.com/lorienceramica?evlk=cG5rb2lpOW02aW11"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2.5 transition hover:text-white hover:underline underline-offset-2"
                >
                  <Instagram className="h-4 w-4 text-[#C9E6E0] shrink-0" />
                  @lorien.ceramica
                </a>
              </p>
            </div>
          </div>

          <div className="lg:col-span-4 grid grid-cols-2 gap-8">
            <div>
              <h4 className="font-sans text-xs font-semibold uppercase tracking-[0.2em] text-[#C9E6E0]">
                El Atelier
              </h4>
              <ul className="mt-4 space-y-3 text-sm text-[#C3D0CD]">
                <li>
                  <Link to="/talleres" className="hover:text-white transition">
                    Talleres Regulares
                  </Link>
                </li>
                <li>
                  <Link to="/talleres?category=seminario" className="hover:text-white transition">
                    Seminarios Intensivos
                  </Link>
                </li>
                <li>
                  <Link to="/calendario" className="hover:text-white transition">
                    Calendario y Cupos
                  </Link>
                </li>
                <li>
                  <Link to="/celebraciones" className="hover:text-white transition">
                    Celebraciones Especiales
                  </Link>
                </li>
              </ul>
            </div>
            <div>
              <h4 className="font-sans text-xs font-semibold uppercase tracking-[0.2em] text-[#C9E6E0]">
                Alumnas
              </h4>
              <ul className="mt-4 space-y-3 text-sm text-[#C3D0CD]">
                <li>
                  <Link to="/portal-alumnas" className="hover:text-white transition">
                    Portal de Asistencia
                  </Link>
                </li>
                <li>
                  <Link to="/mi-reserva" className="hover:text-white transition">
                    Consultar mi Reserva
                  </Link>
                </li>
                <li>
                  <Link to="/celebraciones#cotizador" className="hover:text-white transition">
                    Cotizar Evento Privado
                  </Link>
                </li>
                <li>
                  <Link to="/contacto" className="hover:text-white transition">
                    Contacto
                  </Link>
                </li>
                <li>
                  <Link to="/admin" className="hover:text-white transition">
                    Acceso Administración
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="lg:col-span-4">
            <h4 className="font-sans text-xs font-semibold uppercase tracking-[0.2em] text-[#C9E6E0]">
              Novedades y Nuevas Fechas
            </h4>
            <p className="mt-4 text-sm text-[#B9C7C4]">
              Enterate antes que nadie cuando abrimos nuevos cupos de torno, seminarios de esmaltes y
              horneadas especiales en Buenos Aires.
            </p>
            <form onSubmit={handleSubscribe} className="mt-5 flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8BA39E]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@email.com"
                  className="w-full rounded-full border border-[#394A47] bg-[#283331] py-2.5 pl-10 pr-4 text-sm text-white placeholder-[#8BA39E] focus:border-[#C9E6E0] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={status === 'loading'}
                className="rounded-full bg-[#C9E6E0] px-5 py-2.5 text-sm font-semibold text-[#1F2726] transition hover:bg-[#E2F2EE] disabled:opacity-60"
              >
                {status === 'loading' ? 'Enviando...' : 'Sumarme'}
              </button>
            </form>
            {feedback && (
              <p
                className={`mt-3 flex items-center gap-1.5 text-xs ${
                  status === 'success' ? 'text-[#C9E6E0]' : 'text-[#F0B39A]'
                }`}
              >
                {status === 'success' && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                {feedback}
              </p>
            )}
          </div>
        </div>

        <div className="mt-12 border-t border-[#2E3A38] pt-8 text-center text-xs text-white/75">
          <p className="inline-flex flex-col items-center justify-center gap-1 sm:flex-row sm:gap-0">
            <span>
              © 2026 Lörien Cerámica · Capital Federal, Buenos Aires. Todos los derechos reservados.
            </span>
            <span className="sm:ml-1.5">
              - Custom by{' '}
              <a
                href="https://www.instagram.com/joapps.app"
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-bold text-white underline-offset-2 hover:underline"
              >
                <span className="text-white">J</span>
                <span className="text-[#FFC107]">o</span>
                <span className="text-white">Apps</span>
              </a>
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}
