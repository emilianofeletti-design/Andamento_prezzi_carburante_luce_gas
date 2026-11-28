import { useState } from 'react';

interface EditorialImageProps {
  src: string;
  alt: string;
  kicker?: string;
  caption?: string;
  className?: string;
}

export function EditorialImage({
  src,
  alt,
  kicker,
  caption,
  className = '',
}: EditorialImageProps) {
  const [failed, setFailed] = useState(false);

  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-slate-200 bg-slate-900 ${className}`}
    >
      {!failed ? (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          loading="eager"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover block"
        />
      ) : (
        <div
          className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 flex items-center justify-center p-6"
          aria-label={alt}
        >
          <svg
            viewBox="0 0 120 80"
            className="w-24 h-16 text-slate-600 opacity-60"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M8 64L38 30L62 52L82 36L112 64H8Z"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <circle cx="88" cy="22" r="8" stroke="currentColor" strokeWidth="2.5" />
          </svg>
        </div>
      )}

      {(kicker || caption) && (
        <>
          <div
            className="absolute inset-0 bg-gradient-to-t from-slate-950/88 via-slate-950/35 to-transparent pointer-events-none"
            aria-hidden="true"
          />
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 text-white">
            {kicker && (
              <div className="text-[11px] font-medium text-amber-200/95 tracking-wide">
                {kicker}
              </div>
            )}
            {caption && (
              <div className="text-xs sm:text-sm font-medium text-white/95 mt-0.5 leading-snug">
                {caption}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
