import { useId } from 'react';
import cuboltLogo from '../assets/cubolt.svg';
import { isWindows } from './platform';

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

export const ChevronRightIcon = () => (
  <svg {...base} width={12} height={12}>
    <path d="m6 4 4 4-4 4" />
  </svg>
);

export const ChevronDownIcon = () => (
  <svg {...base} width={12} height={12}>
    <path d="m4 6 4 4 4-4" />
  </svg>
);

export const FolderIcon = () => (
  <svg {...base}>
    <path d="M1.5 4.5a1 1 0 0 1 1-1h3l1.2 1.5h6.8a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z" />
  </svg>
);

export const FileIcon = () => (
  <svg {...base}>
    <path d="M4 1.5h5l3 3v10H4z" />
    <path d="M9 1.5v3h3" />
  </svg>
);

export const ImageIcon = () => (
  <svg {...base}>
    <rect x="2" y="3" width="12" height="10" rx="1" />
    <circle cx="5.5" cy="6" r="1" />
    <path d="m2.5 11 3.5-3 2.5 2 2-1.5 3 2.5" />
  </svg>
);

export const CloseIcon = () => (
  <svg {...base} width={12} height={12}>
    <path d="m4 4 8 8M12 4l-8 8" />
  </svg>
);

export const PlusIcon = () => (
  <svg {...base} width={13} height={13}>
    <path d="M8 3v10M3 8h10" />
  </svg>
);

export const RefreshIcon = () => (
  <svg {...base} width={13} height={13}>
    <path d="M13 8a5 5 0 1 1-1.6-3.7" />
    <path d="M13 2.5V5h-2.5" />
  </svg>
);

export const GitBranchIcon = ({ size = 14 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <circle cx="4" cy="3.5" r="1.5" />
    <circle cx="4" cy="12.5" r="1.5" />
    <circle cx="12" cy="5.5" r="1.5" />
    <path d="M4 5v6M12 7c0 2.5-2.3 3.3-5.5 3.5" />
  </svg>
);

export const GitCommitIcon = ({ size = 14 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <circle cx="8" cy="8" r="2.5" />
    <path d="M1.5 8h4M10.5 8h4" />
  </svg>
);

export const TrashIcon = () => (
  <svg {...base} width={13} height={13}>
    <path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.7 9h5.6l.7-9" />
  </svg>
);

export const PencilIcon = () => (
  <svg {...base} width={13} height={13}>
    <path d="m3 13 1-3 7-7 2 2-7 7z" />
  </svg>
);

/** Windows File Explorer mark: the yellow folder with the blue window. */
export const WindowsFileExplorerIcon = ({ size = 14 }: { size?: number }) => {
  // Gradient and filter ids must be unique when several icons share the page.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gold = `explorer-gold-${uid}`;
  const baseFill = `explorer-base-${uid}`;
  const body = `explorer-body-${uid}`;
  const windowFill = `explorer-window-${uid}`;
  const shadow = `explorer-shadow-${uid}`;

  return (
    <svg viewBox="0 0 192 182.85" width={size} height={size} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient
          id={gold}
          x1="96.09"
          y1="0"
          x2="96.09"
          y2="37.11"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset=".46" stopColor="#e09f00" />
          <stop offset="1" stopColor="#bb8500" />
        </linearGradient>
        <linearGradient
          id={baseFill}
          x1="0"
          y1="94.52"
          x2="192"
          y2="94.52"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#ffe28e" />
          <stop offset="1" stopColor="#ffcf48" />
        </linearGradient>
        <linearGradient
          id={body}
          x1="19.35"
          y1="19.25"
          x2="177.44"
          y2="177.35"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#ffd65e" />
          <stop offset=".26" stopColor="#fed45a" />
          <stop offset=".46" stopColor="#fdd151" />
          <stop offset=".64" stopColor="#fccb40" />
          <stop offset=".81" stopColor="#f9c229" />
          <stop offset=".97" stopColor="#f6b70c" />
          <stop offset="1" stopColor="#f6b505" />
        </linearGradient>
        <linearGradient
          id={windowFill}
          x1="62.84"
          y1="101.18"
          x2="124.72"
          y2="189.57"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#1391dd" />
          <stop offset=".28" stopColor="#118cd8" />
          <stop offset=".6" stopColor="#0b7dcc" />
          <stop offset=".94" stopColor="#0166b7" />
          <stop offset="1" stopColor="#0062b4" />
        </linearGradient>
        <filter id={shadow} x="18.11" y="97.85" width="157" height="85" filterUnits="userSpaceOnUse">
          <feOffset dx="1" dy="-1" />
          <feGaussianBlur result="blur" stdDeviation="5" />
          <feFlood floodColor="#000" floodOpacity=".2" />
          <feComposite in2="blur" operator="in" />
          <feComposite in="SourceGraphic" />
        </filter>
      </defs>
      <path
        fill={`url(#${gold})`}
        d="M.18,37.11V8.33C.18,3.73,3.91,0,8.52,0h49.87c4.6,0,9.36,3.55,19.4,17.85h104.6c5.31,0,9.62,3.31,9.62,8.62v10.64H.18Z"
      />
      <path
        fill={`url(#${baseFill})`}
        d="M0,38.91c0-4.95,4.01-8.96,8.96-8.96h51.85c5.62,0,17.36-8.55,17.23-8.68-.11-.11,79.47-.04,105.69,0,4.57,0,8.27,3.71,8.27,8.28v129.69c0,4.75-3.85,8.6-8.6,8.6H8.77c-4.84,0-8.77-3.92-8.77-8.77V38.91Z"
      />
      <path
        fill={`url(#${body})`}
        d="M0,42.6c0-5.32,4.32-9.64,9.64-9.64h51.17c5.62,0,17.36-8.55,17.23-8.68-.11-.11,79.47-.04,105.69,0,4.57,0,8.27,3.71,8.27,8.28v126.69c0,4.75-3.85,8.6-8.6,8.6H8.77c-4.84,0-8.77-3.92-8.77-8.77V42.6Z"
      />
      <path
        fill={`url(#${windowFill})`}
        filter={`url(#${shadow})`}
        d="M54.89,113.87h82.04c12.07,0,21.87,9.8,21.87,21.87v32.26H33.02v-32.26c0-12.07,9.8-21.87,21.87-21.87Z"
      />
      <line
        x1="59.91"
        y1="140.6"
        x2="131.4"
        y2="140.6"
        stroke="#114a8b"
        strokeWidth="6"
        strokeLinecap="round"
        strokeMiterlimit="10"
      />
    </svg>
  );
};

/** Neutral fallback for macOS and Linux, where the OS has a different file manager. */
export const FileManagerIcon = ({ size = 14 }: { size?: number }) => (
  <svg {...base} width={size} height={size}>
    <path d="M1.5 4.5a1 1 0 0 1 1-1h3l1.2 1.5h6.8a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z" />
    <path d="M9.5 8.25h4M12 6.25l2 2-2 2" />
  </svg>
);

/**
 * Icon for "open/reveal in file manager" actions. Windows gets its File
 * Explorer mark; macOS and Linux get the neutral folder icon.
 */
export const RevealInFileManagerIcon = ({
  platform,
  size = 14,
}: {
  platform?: string;
  size?: number;
}) =>
  isWindows(platform) ? (
    <WindowsFileExplorerIcon size={size} />
  ) : (
    <FileManagerIcon size={size} />
  );

export const UndoIcon = () => (
  <svg {...base}>
    <path d="M6 3 2.5 6.5 6 10" />
    <path d="M2.5 6.5h6a4.5 4.5 0 0 1 0 9h-3" />
  </svg>
);

export const RedoIcon = () => (
  <svg {...base}>
    <path d="M10 3l3.5 3.5L10 10" />
    <path d="M13.5 6.5h-6a4.5 4.5 0 0 0 0 9h3" />
  </svg>
);

export const PlayIcon = () => (
  <svg {...base}>
    <path d="M5 3.5v9l7-4.5z" />
  </svg>
);

export const FileAddIcon = () => (
  <svg {...base}>
    <path d="M4 1.5h5l3 3v10H4z" />
    <path d="M9 1.5v3h3" />
    <path d="M8 7.5v4M6 9.5h4" />
  </svg>
);

export const FolderAddIcon = () => (
  <svg {...base}>
    <path d="M1.5 4.5a1 1 0 0 1 1-1h3l1.2 1.5h6.8a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z" />
    <path d="M8 7.5v4M6 9.5h4" />
  </svg>
);

export const SearchIcon = () => (
  <svg {...base}>
    <circle cx="7" cy="7" r="4" />
    <path d="m10 10 3.5 3.5" />
  </svg>
);

export const CollapseIcon = () => (
  <svg {...base}>
    <path d="M3 5.5h10M3 10.5h10M6 2.5l2 2 2-2M6 13.5l2-2 2 2" />
  </svg>
);

export const CopyIcon = () => (
  <svg {...base}>
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.2" />
    <path d="M10.5 3.5V3a1 1 0 0 0-1-1h-6a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h.5" />
  </svg>
);

export const CutIcon = () => (
  <svg {...base}>
    <circle cx="4.5" cy="11.5" r="1.8" />
    <circle cx="11.5" cy="11.5" r="1.8" />
    <path d="M5.6 10 12 2.5M10.4 10 4 2.5" />
  </svg>
);

export const PasteIcon = () => (
  <svg {...base}>
    <path d="M5.5 3H4a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V4a1 1 0 0 0-1-1h-1.5" />
    <rect x="5.5" y="1.8" width="5" height="2.6" rx=".8" />
  </svg>
);

export const ProjectManagerIcon = () => (
  <svg {...base}>
    <path d="M1.5 4.5a1 1 0 0 1 1-1h3l1.2 1.5h6.8a1 1 0 0 1 1 1v6.5a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z" />
    <rect x="4.5" y="7" width="2.4" height="2.2" rx=".4" />
    <rect x="9.1" y="7" width="2.4" height="2.2" rx=".4" />
    <rect x="4.5" y="10.2" width="2.4" height="1" rx=".4" />
    <rect x="9.1" y="10.2" width="2.4" height="1" rx=".4" />
  </svg>
);

export const EditorIcon = () => (
  <svg {...base}>
    <rect x="2" y="2.5" width="12" height="11" rx="1" />
    <path d="M2 6h12M6 6v7.5" />
  </svg>
);

export const CubeMark = ({ size = 20 }: { size?: number }) => (
  <img
    className="cubolt-mark"
    src={cuboltLogo}
    width={size}
    height={size}
    alt=""
    aria-hidden
    draggable={false}
  />
);
