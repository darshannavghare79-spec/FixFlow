import { Link } from 'react-router-dom';

interface PhaseModulePlaceholderProps {
  title: string;
  description: string;
  phaseLabel: string;
  icon: string;
}

export function PhaseModulePlaceholder({
  title,
  description,
  phaseLabel,
  icon,
}: PhaseModulePlaceholderProps) {
  return (
    <section className="rounded-lg bg-light-surface-container-lowest border border-light-outline-variant/60 p-gutter-xl shadow-sm flex flex-col items-start gap-gutter-md max-w-3xl">
      <div className="flex items-center gap-gutter-md">
        <span className="w-12 h-12 rounded-md bg-accent-container text-on-accent-container flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            {icon}
          </span>
        </span>
        <div className="flex flex-col gap-gutter-xs">
          <span className="inline-flex w-fit items-center px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-sm">
            {phaseLabel}
          </span>
          <h1 className="font-headline text-headline-md text-light-primary">{title}</h1>
        </div>
      </div>
      <p className="font-body text-body-md text-light-on-surface-variant">{description}</p>
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded bg-accent text-on-accent font-label text-label-md hover:bg-light-secondary transition-colors duration-state-change"
      >
        <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
          arrow_back
        </span>
        <span>Back to Dashboard</span>
      </Link>
    </section>
  );
}
