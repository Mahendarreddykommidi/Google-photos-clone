import React from 'react';
import { cn } from '../../lib/utils.ts';

export const LogoMark: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={cn('h-7 w-7 shrink-0', className)}
    aria-hidden="true"
  >
    <path d="M16 4C16 10.6274 10.6274 16 4 16C4 9.37258 9.37258 4 16 4Z" fill="#EA4335" />
    <path d="M28 16C21.3726 16 16 10.6274 16 4C22.6274 4 28 9.37258 28 16Z" fill="#FBBC04" />
    <path d="M16 28C16 21.3726 21.3726 16 28 16C28 22.6274 22.6274 28 16 28Z" fill="#4285F4" />
    <path d="M4 16C10.6274 16 16 21.3726 16 28C9.37258 28 4 22.6274 4 16Z" fill="#34A853" />
    <circle cx="16" cy="16" r="2.2" className="fill-background" />
  </svg>
);
