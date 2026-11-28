import { ChangeEvent, useState } from 'react';
import { Image as ImageIcon, Upload } from 'lucide-react';
import { api } from '../lib/api';

const PRESET_IMAGES = [
  { url: '/images/workshop-handbuilding.jpg', label: 'Modelado' },
  { url: '/images/workshop-wheel.jpg', label: 'Torno' },
  { url: '/images/seminar-tableware.jpg', label: 'Vajilla' },
  { url: '/images/seminar-glazing.jpg', label: 'Esmaltes' },
  { url: '/images/kiln-rental.jpg', label: 'Horno' },
  { url: '/images/celebration-event.jpg', label: 'Celebración' },
  { url: '/images/hero-atelier.jpg', label: 'Atelier' },
];

interface ImagePickerFieldProps {
  token: string;
  value: string;
  onChange: (url: string) => void;
  label?: string;
}

export function ImagePickerField({
  token,
  value,
  onChange,
  label = 'Foto de portada',
}: ImagePickerFieldProps) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > 6.5 * 1024 * 1024) {
      setError('La imagen debe pesar menos de 6.5 MB.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
        reader.readAsDataURL(file);
      });
      const res = await api.adminUploadImage(token, dataUrl);
      onChange(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error subiendo imagen.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  return (
    <div className="space-y-2.5 rounded-2xl border border-[#E6DFD5] bg-[#FAF8F4] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#546B66]">
          <ImageIcon className="h-3.5 w-3.5 text-[#5B8C83]" />
          {label}
        </label>
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#1F2726] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#324240]">
          <Upload className="h-3.5 w-3.5 text-[#C9E6E0]" />
          {uploading ? 'Subiendo...' : 'Subir foto desde mi PC'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            disabled={uploading}
            className="hidden"
          />
        </label>
      </div>

      <div className="grid items-center gap-3 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <div className="h-24 w-full overflow-hidden rounded-xl border border-[#DFDDD6] bg-white">
            {value ? (
              <img src={value} alt="Vista previa" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-[#8C9996]">
                Sin foto
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2 sm:col-span-8">
          <input
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="URL o ruta de la foto (/images/... o https://...)"
            className="w-full rounded-xl border border-[#DFDDD6] bg-white px-3 py-2 text-xs focus:border-[#5B8C83] focus:outline-none"
          />
          <div className="flex flex-wrap gap-1.5">
            {PRESET_IMAGES.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => onChange(preset.url)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                  value === preset.url
                    ? 'border-[#5B8C83] bg-[#E2F2EE] text-[#1F2726]'
                    : 'border-[#DFDDD6] bg-white text-[#546B66] hover:bg-[#F2EEE7]'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <p className="text-xs text-[#9A3E20]">{error}</p>}
    </div>
  );
}
