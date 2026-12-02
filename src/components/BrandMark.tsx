interface BrandMarkProps {
  brandName?: string;
  variant?: 'dark' | 'light';
  size?: 'sm' | 'md';
}

export function BrandMark({ brandName = 'Kordia', variant = 'light', size = 'md' }: BrandMarkProps) {
  const textColor = variant === 'dark' ? 'text-white' : 'text-[#12241E]';
  const iconBg = variant === 'dark' ? '#A5E52D' : '#06382D';
  const iconInner = variant === 'dark' ? '#042D24' : '#A5E52D';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width={size === 'sm' ? 26 : 30}
        height={size === 'sm' ? 26 : 30}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill={iconBg} />
        <path
          d="M9 8.5V23.5M14.5 16L22.5 8.5M14.5 16L22.5 23.5"
          stroke={iconInner}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="20" y="14.2" width="3.6" height="3.6" rx="0.8" fill={iconInner} />
      </svg>
      <span
        className={`font-display font-bold tracking-tight ${
          size === 'sm' ? 'text-base' : 'text-lg'
        } ${textColor}`}
      >
        {brandName}
      </span>
    </span>
  );
}
