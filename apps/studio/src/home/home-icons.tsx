const base = {
  viewBox: '0 0 16 16',
  width: 14,
  height: 14,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.4,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
} as const;

export const GlobeIcon = ({ size = 14 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <circle cx="8" cy="8" r="6" />
    <path d="M2 8h12M8 2c1.7 1.8 2.5 3.8 2.5 6S9.7 12.2 8 14M8 2C6.3 3.8 5.5 5.8 5.5 8s.8 4.2 2.5 6" />
  </svg>
);

export const SearchIcon = () => (
  <svg {...base}>
    <circle cx="7" cy="7" r="4.5" />
    <path d="m10.4 10.4 3.1 3.1" />
  </svg>
);

export const PinIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg {...base} fill={filled ? 'currentColor' : 'none'} width={13} height={13}>
    <path d="M6 2.5h4l-.6 3 2.1 2.1H4.5L6.6 5.5z" />
    <path d="M8 7.6v5.9" />
  </svg>
);

export const ExternalIcon = () => (
  <svg {...base} width={13} height={13}>
    <path d="M9 2.5h4.5V7" />
    <path d="M13.5 2.5 7 9" />
    <path d="M12 9.5V13a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V4A.5.5 0 0 1 3 3.5h3.5" />
  </svg>
);

export const ClockIcon = () => (
  <svg {...base} width={13} height={13}>
    <circle cx="8" cy="8" r="6" />
    <path d="M8 4.5V8l2.3 1.5" />
  </svg>
);

export const GridIcon = () => (
  <svg {...base} width={13} height={13}>
    <rect x="2.5" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="9" y="2.5" width="4.5" height="4.5" rx="1" />
    <rect x="2.5" y="9" width="4.5" height="4.5" rx="1" />
    <rect x="9" y="9" width="4.5" height="4.5" rx="1" />
  </svg>
);

export const ListIcon = () => (
  <svg {...base} width={13} height={13}>
    <path d="M5 4h8M5 8h8M5 12h8" />
    <circle cx="2.5" cy="4" r=".6" fill="currentColor" />
    <circle cx="2.5" cy="8" r=".6" fill="currentColor" />
    <circle cx="2.5" cy="12" r=".6" fill="currentColor" />
  </svg>
);

export const ArrowRightIcon = () => (
  <svg {...base} width={14} height={14}>
    <path d="M2.5 8h11M9 3.5 13.5 8 9 12.5" />
  </svg>
);

export const SparkIcon = () => (
  <svg {...base} width={14} height={14}>
    <path d="M8 1.5c.5 3 1.5 4 4.5 4.5-3 .5-4 1.5-4.5 4.5-.5-3-1.5-4-4.5-4.5 3-.5 4-1.5 4.5-4.5z" />
    <path d="M12.5 9.5c.25 1.4.85 2 2.25 2.25-1.4.25-2 .85-2.25 2.25-.25-1.4-.85-2-2.25-2.25 1.4-.25 2-.85 2.25-2.25z" />
  </svg>
);

export const FolderOpenIcon = () => (
  <svg {...base} width={18} height={18}>
    <path d="M1.8 5.2a1 1 0 0 1 1-1h3.1l1.2 1.5h5.9a1 1 0 0 1 1 1v1.1" />
    <path d="M2.3 7.7h12.4l-1.1 5.6a1 1 0 0 1-1 .8H3.2a1 1 0 0 1-1-.8z" />
  </svg>
);

export const FilePlusIcon = () => (
  <svg {...base} width={18} height={18}>
    <path d="M4 1.8h5l3 3v9.4H4z" />
    <path d="M9 1.8v3h3" />
    <path d="M8 8v4M6 10h4" />
  </svg>
);

export const CodeIcon = () => (
  <svg {...base} width={18} height={18}>
    <path d="m5.5 4.5-4 3.5 4 3.5M10.5 4.5l4 3.5-4 3.5" />
  </svg>
);

export const CubeSmallIcon = ({ size = 18 }: { size?: number }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M12 2.5 21 7.5v9L12 21.5 3 16.5v-9z" />
    <path d="M3 7.5 12 12.5l9-5" />
    <path d="M12 12.5v9" />
  </svg>
);

export const CloseSmallIcon = () => (
  <svg {...base} width={12} height={12}>
    <path d="m4 4 8 8M12 4l-8 8" />
  </svg>
);

export const CheckIcon = () => (
  <svg {...base} width={13} height={13}>
    <path d="m3 8.5 3.2 3.2L13 4.5" />
  </svg>
);

export const RefreshIcon = () => (
  <svg {...base} width={13} height={13}>
    <path d="M13 8a5 5 0 1 1-1.6-3.7" />
    <path d="M13 2.5V5h-2.5" />
  </svg>
);

export const WebsiteIcon = () => (
  <svg {...base} width={16} height={16}>
    <rect x="2" y="2.5" width="12" height="11" rx="1.5" />
    <path d="M2 5.5h12" />
    <circle cx="4" cy="4" r=".5" fill="currentColor" stroke="none" />
    <circle cx="5.6" cy="4" r=".5" fill="currentColor" stroke="none" />
  </svg>
);

export const ReactIcon = () => (
  <svg {...base} width={16} height={16}>
    <circle cx="8" cy="8" r="1.1" fill="currentColor" stroke="none" />
    <ellipse cx="8" cy="8" rx="6" ry="2.4" />
    <ellipse cx="8" cy="8" rx="6" ry="2.4" transform="rotate(60 8 8)" />
    <ellipse cx="8" cy="8" rx="6" ry="2.4" transform="rotate(120 8 8)" />
  </svg>
);

export const VueIcon = () => (
  <svg {...base} width={16} height={16}>
    <path d="M2 3.2h2.7L8 9.1l3.3-5.9H14L8 13z" />
    <path d="M5.7 3.2h1.6L8 4.6l.7-1.4h1.6L8 7.6z" />
  </svg>
);

export const NextIcon = () => (
  <svg {...base} width={16} height={16}>
    <rect x="2" y="2" width="12" height="12" rx="2" />
    <path d="M5.5 11V5l5 6V5" />
  </svg>
);

export const VanillaIcon = () => (
  <svg {...base} width={16} height={16}>
    <path d="M5.5 4 2 8l3.5 4" />
    <path d="m10.5 4 3.5 4-3.5 4" />
    <path d="m9 3-2 10" />
  </svg>
);

export const SvelteIcon = () => (
  <svg {...base} width={16} height={16}>
    <path d="M11.9 3.2c-1.6-1.1-3.8-.8-5.2.6L4.5 6c-1 1-1 2.5 0 3.4.4.4.9.6 1.3.7-.4.1-.9.3-1.3.7-1 1-1 2.5 0 3.4l1.7 1.7c1.4 1.4 3.6 1.7 5.2.6" />
    <path d="M6.1 9.9c.3.3.7.4 1.1.4h1.6c.4 0 .8.1 1.1.4" />
  </svg>
);

export const AngularIcon = () => (
  <svg {...base} width={16} height={16}>
    <path d="M8 2 13 3.8l-.8 7.2L8 14l-4.2-3L3 3.8z" />
    <path d="m5.7 6 2.3 5 2.3-5" />
    <path d="M6.6 9.3h2.8" />
  </svg>
);

export const PlayIcon = () => (
  <svg {...base} width={15} height={15}>
    <path d="M5 3.3v9.4L12.4 8z" />
  </svg>
);
