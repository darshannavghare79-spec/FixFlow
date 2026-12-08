export function FixFlowBrandMark({ size = 36 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="8" fill="#001432" />
      <path
        d="M11 12.5C11 11.6716 11.6716 11 12.5 11H24.5C25.0523 11 25.5 11.4477 25.5 12V14.5C25.5 15.0523 25.0523 15.5 24.5 15.5H15.5V17.5H22C22.5523 17.5 23 17.9477 23 18.5V20.5C23 21.0523 22.5523 21.5 22 21.5H15.5V25C15.5 25.5523 15.0523 26 14.5 26H12C11.4477 26 11 25.5523 11 25V12.5Z"
        fill="#FFFFFF"
      />
      <circle cx="24" cy="23.5" r="3.5" fill="#2563EB" />
    </svg>
  );
}

export function PortalShieldMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="6" fill="#13294B" />
      <path
        d="M14 6L21 9.5V14.5C21 18.6 18 21.8 14 23C10 21.8 7 18.6 7 14.5V9.5L14 6Z"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path
        d="M11 14L13 16L17 12"
        stroke="#DBE1FF"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
