import React from 'react';

export function BrandLogo({ showText = true }: { showText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="28"
        height="28"
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="28"
          height="28"
          rx="7"
          className="fill-[#087F8C] dark:fill-[#25A6A0]"
        />
        <path
          d="M8.5 19.5V8.5L14.5 16.5V8.5"
          stroke="white"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M17.5 14.5L19.5 16.5L22.5 11.5"
          stroke="#F4C95D"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showText && (
        <span className="font-display font-bold text-lg tracking-tight text-[#075B66] dark:text-[#F0F7F6]">
          Nexus Evaluator
        </span>
      )}
    </span>
  );
}
