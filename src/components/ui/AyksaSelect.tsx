import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export interface AyksaSelectOption {
  value: string;
  label: string;
}

interface AyksaSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: AyksaSelectOption[];
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
  buttonClassName?: string;
  menuAlign?: 'left' | 'right';
}

export function AyksaSelect({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  ariaLabel,
  className = '',
  buttonClassName = '',
  menuAlign = 'left',
}: AyksaSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs sm:text-sm bg-[#F3F8FA] border rounded-lg text-left text-[#173E48] transition-colors focus:outline-none whitespace-nowrap ${
          open
            ? 'border-[#0E6670] ring-2 ring-[#83D4CE]/35'
            : 'border-[#DCE6E9] hover:border-[#0E6670]/60'
        } ${buttonClassName}`}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown
          className={`h-4 w-4 text-[#0E6670] shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute ${
            menuAlign === 'right' ? 'right-0' : 'left-0'
          } mt-1.5 min-w-full w-max max-w-[340px] bg-white border border-[#DCE6E9] rounded-xl shadow-lg z-40 py-1 max-h-60 overflow-y-auto ayksa-scroll`}
        >
          {options.length === 0 ? (
            <div className="px-3 py-2.5 text-xs text-[#71858A]">
              No options available
            </div>
          ) : (
            options.map((opt) => {
              const isSelected = opt.value === value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-xs sm:text-sm text-left transition-colors ${
                    isSelected
                      ? 'bg-[#E9F4F5] text-[#064B55] font-semibold'
                      : 'text-[#173E48] hover:bg-[#F3F8FA]'
                  }`}
                >
                  <span className="truncate">{opt.label}</span>
                  {isSelected && <Check className="h-3.5 w-3.5 text-[#0E6670] shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
