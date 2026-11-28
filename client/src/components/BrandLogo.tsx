interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  dark?: boolean;
}

export function BrandLogo({ size = 'md', showText = true, dark = false }: BrandLogoProps) {
  const dimensions =
    size === 'sm' ? 'h-11 w-11' : size === 'lg' ? 'h-20 w-20' : 'h-14 w-14';

  return (
    <div className="inline-flex items-center gap-3 select-none">
      <div className={`${dimensions} relative shrink-0`}>
        <img
          src="/images/logo-lorien.png?v=2"
          alt="Logo Lörien Cerámica"
          className="h-full w-full object-contain drop-shadow-[0_1px_2px_rgba(31,39,38,0.12)]"
        />
      </div>
      {showText && (
        <div className="leading-tight">
          <div
            className={`font-display text-2xl tracking-[0.22em] font-medium ${
              dark ? 'text-white' : 'text-[#1F2726]'
            }`}
          >
            LÖRIEN
          </div>
          <div
            className={`text-[10px] tracking-[0.34em] uppercase ${
              dark ? 'text-[#C9E6E0]' : 'text-[#546B66]'
            }`}
          >
            Cerámica · Buenos Aires
          </div>
        </div>
      )}
    </div>
  );
}
