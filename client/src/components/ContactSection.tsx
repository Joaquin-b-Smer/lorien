import { FormEvent, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Instagram,
  Mail,
  MapPin,
  Send,
  Sparkles,
} from 'lucide-react';

const WEB3FORMS_ACCESS_KEY = '39b32873-a2cc-479a-9fc5-74e9179b77c4';

const SUBJECT_OPTIONS = ['Taller', 'Celebración', 'Seminario', 'Otra consulta'] as const;

export function ContactSection() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState<string>('Taller');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setStatus('idle');
    setErrorMsg('');

    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          access_key: WEB3FORMS_ACCESS_KEY,
          name: name.trim(),
          email: email.trim(),
          subject,
          message: message.trim(),
          from_name: 'Web Lorien Cerámica',
          redirect: false,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(
          data.message || 'No pudimos enviar tu consulta en este momento. Intentá nuevamente.'
        );
      }

      setStatus('success');
      setName('');
      setEmail('');
      setSubject('Taller');
      setMessage('');
    } catch (err) {
      setStatus('error');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No pudimos enviar tu consulta. Verificá tu conexión e intentá otra vez.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="contacto"
      className="border-t border-[#E6DFD5] celadon-halo py-20"
    >
      <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B7DCD4] bg-white/90 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#395D56]">
            <Sparkles className="h-3.5 w-3.5 text-[#5B8C83]" />
            Contacto
          </span>
          <h2 className="mt-3 font-display text-4xl font-medium text-[#1F2726] sm:text-5xl">
            ¿Tenés alguna consulta? Escribinos
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#4A5755] sm:text-base">
            Consultanos por talleres, seminarios, celebraciones privadas o alquiler de horno. Te
            respondemos directamente a tu correo electrónico.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-10 rounded-3xl border border-[#DFDDD6] bg-white p-6 shadow-md sm:p-9 space-y-5"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="contact-name"
                className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#546B66]"
              >
                Nombre *
              </label>
              <input
                id="contact-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tu nombre y apellido"
                className="mt-1.5 w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm text-[#1F2726] focus:border-[#5B8C83] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="contact-email"
                className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#546B66]"
              >
                Correo electrónico *
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7A77]" />
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tu@correo.com"
                  className="w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] py-3 pl-10 pr-4 text-sm text-[#1F2726] focus:border-[#5B8C83] focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="contact-subject"
              className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#546B66]"
            >
              Asunto *
            </label>
            <select
              id="contact-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1.5 w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm text-[#1F2726] focus:border-[#5B8C83] focus:bg-white focus:outline-none"
            >
              {SUBJECT_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="contact-message"
              className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#546B66]"
            >
              Mensaje *
            </label>
            <textarea
              id="contact-message"
              rows={4}
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Contanos en qué podemos ayudarte..."
              className="mt-1.5 w-full rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] px-4 py-3 text-sm text-[#1F2726] focus:border-[#5B8C83] focus:bg-white focus:outline-none"
            />
          </div>

          {status === 'success' && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-[#B7DCD4] bg-[#EBF6F3] px-4 py-3.5 text-sm font-medium text-[#28534B]">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[#395D56]" />
              ¡Gracias! Te respondemos en 24hs a tu correo
            </div>
          )}

          {status === 'error' && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-[#E5B8A5] bg-[#FDF3EE] px-4 py-3.5 text-sm font-medium text-[#8F3F20]">
              <AlertCircle className="h-5 w-5 shrink-0" />
              {errorMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#1F2726] px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#324240] disabled:opacity-60"
          >
            <Send className="h-4 w-4 text-[#C9E6E0]" />
            {submitting ? 'Enviando consulta...' : 'Enviar'}
          </button>
        </form>

        {/* Contact details below form */}
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <a
            href="https://www.instagram.com/lorienceramica?evlk=cG5rb2lpOW02aW11"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#E6DFD5] bg-white/90 px-4 py-3.5 text-sm font-medium text-[#1F2726] transition hover:border-[#5B8C83] hover:bg-[#F1F9F7]"
          >
            <Instagram className="h-4 w-4 text-[#5B8C83] shrink-0" />
            <span>@lorien.ceramica</span>
          </a>

          <a
            href="https://maps.app.goo.gl/v2w8oMdg23PoJd9w9?g_st=ic"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#E6DFD5] bg-white/90 px-4 py-3.5 text-sm font-medium text-[#1F2726] transition hover:border-[#5B8C83] hover:bg-[#F1F9F7]"
          >
            <MapPin className="h-4 w-4 text-[#5B8C83] shrink-0" />
            <span>Ballivian 2329</span>
          </a>

          <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#E6DFD5] bg-white/90 px-4 py-3.5 text-center text-sm font-medium text-[#1F2726]">
            <Clock className="h-4 w-4 text-[#5B8C83] shrink-0" />
            <span className="text-xs sm:text-sm">Lunes a Sábados de 9:00 a 21:00 hs</span>
          </div>
        </div>
      </div>
    </section>
  );
}
