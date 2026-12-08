import { Package } from 'lucide-react';
import { useState } from 'react';

interface ProductThumbProps {
  src?: string;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ProductThumb({ src, alt, size = 'sm' }: ProductThumbProps) {
  const [failed, setFailed] = useState(false);

  const dims =
    size === 'lg'
      ? 'h-16 w-16 rounded-xl'
      : size === 'md'
        ? 'h-12 w-12 rounded-lg'
        : 'h-10 w-10 rounded-lg';

  if (!src || failed) {
    return (
      <div
        className={`${dims} shrink-0 bg-[#F3F8FA] border border-[#DCE6E9] flex items-center justify-center text-[#0E6670]`}
        aria-label={alt}
      >
        <Package className="h-4 w-4" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${dims} shrink-0 object-cover bg-[#F3F8FA] border border-[#DCE6E9]`}
    />
  );
}
