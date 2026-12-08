import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: string;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col items-center text-center gap-gutter-md">
      <span className="w-12 h-12 rounded-full bg-light-surface-container-low text-light-on-surface-variant flex items-center justify-center">
        <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
          {icon}
        </span>
      </span>
      <div className="flex flex-col gap-gutter-xs max-w-md">
        <h3 className="font-title text-title-md text-light-primary">{title}</h3>
        <p className="font-body text-body-md text-light-on-surface-variant">{description}</p>
      </div>
      {action}
    </div>
  );
}
