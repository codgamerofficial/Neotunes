'use client';

import React from 'react';
import { Loader2 } from 'lucide-react';

export interface NeoButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 
    | 'primary' 
    | 'secondary' 
    | 'ghost' 
    | 'danger' 
    | 'lime' 
    | 'cyan' 
    | 'outline' 
    | 'glass' 
    | 'brutalist' 
    | 'brutalist-cyan';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  isLoading?: boolean;
  children: React.ReactNode;
}

export const NeoButton: React.FC<NeoButtonProps> = ({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled = false,
  className = '',
  children,
  ...props
}) => {
  const baseStyles = 'inline-flex items-center justify-center font-sans font-semibold rounded-full transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed select-none active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--keyColor)]/50';

  const sizeStyles = {
    sm: 'text-xs px-3.5 py-1.5 min-h-[36px] gap-1.5 font-bold',
    md: 'text-xs sm:text-sm px-5 py-2.5 min-h-[44px] gap-2 font-bold',
    lg: 'text-sm sm:text-base px-6 py-3.5 min-h-[50px] gap-2.5 font-extrabold',
    icon: 'p-2.5 min-h-[44px] min-w-[44px]',
  };

  const variantStyles = {
    primary: 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] hover:brightness-110 shadow-md',
    lime: 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] hover:brightness-110 shadow-md',
    cyan: 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] hover:brightness-110 shadow-md',
    secondary: 'bg-[var(--surface-elevated)] text-[var(--systemPrimary)] border border-[var(--border-subtle)] hover:bg-[var(--systemQuaternary)]',
    outline: 'bg-transparent text-[var(--systemPrimary)] border border-[var(--border-subtle)] hover:bg-[var(--systemQuinary)]',
    ghost: 'bg-transparent text-[var(--systemSecondary)] hover:text-[var(--systemPrimary)] hover:bg-[var(--systemQuinary)]',
    glass: 'glass-material text-[var(--systemPrimary)] border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]',
    danger: 'bg-red-500/12 text-red-500 border border-red-500/25 hover:bg-red-500/20',
    brutalist: 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] border border-[var(--keyColor)] shadow-md',
    'brutalist-cyan': 'bg-[var(--keyColorBG)] text-[var(--keyColorText)] border border-[var(--keyColor)] shadow-md',
  };

  return (
    <button
      disabled={disabled || isLoading}
      className={`${baseStyles} ${sizeStyles[size]} ${variantStyles[variant]} ${className}`}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin text-current" />
          <span>Loading...</span>
        </>
      ) : (
        children
      )}
    </button>
  );
};

export default NeoButton;
