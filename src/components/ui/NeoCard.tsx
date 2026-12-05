import React from 'react';

export interface NeoCardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  interactive?: boolean;
  glass?: boolean;
  brutalist?: boolean;
  brutalistCyan?: boolean;
  children: React.ReactNode;
}

export const NeoCard: React.FC<NeoCardProps> = ({
  elevated = false,
  interactive = false,
  glass = false,
  brutalist = false,
  brutalistCyan = false,
  className = '',
  children,
  ...props
}) => {
  return (
    <div
      className={`
        rounded-2xl transition-all duration-200
        ${
          brutalist
            ? 'bg-[var(--surface-elevated)] border border-[var(--keyColor)] shadow-lg'
            : brutalistCyan
            ? 'bg-[var(--surface-elevated)] border border-[var(--keyColor)] shadow-lg'
            : elevated
            ? 'bg-[var(--surface-elevated)] border border-[var(--border-subtle)] shadow-xl'
            : glass
            ? 'bg-[var(--surface-glass)] backdrop-blur-2xl border border-[var(--border-subtle)] shadow-glass'
            : 'bg-[var(--surface-glass)] backdrop-blur-xl border border-[var(--border-subtle)]'
        }
        ${
          interactive && !brutalist && !brutalistCyan
            ? 'cursor-pointer hover:border-[var(--keyColor)]/40 hover:bg-[var(--surface-elevated)] active:scale-[0.985] hover:shadow-lg'
            : ''
        }
        ${
          interactive && (brutalist || brutalistCyan)
            ? 'cursor-pointer hover:translate-x-[-2px] hover:translate-y-[-2px] active:translate-x-[1px] active:translate-y-[1px]'
            : ''
        }
        ${className}
      `}
      {...props}
    >
      {children}
    </div>
  );
};

export default NeoCard;
