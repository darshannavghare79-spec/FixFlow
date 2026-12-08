interface ErrorBannerProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({
  title = 'Something went wrong',
  message,
  onRetry,
}: ErrorBannerProps) {
  return (
    <div
      role="alert"
      className="rounded-md bg-light-error-container text-light-on-error-container p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
    >
      <div className="flex items-start gap-gutter-sm">
        <span className="material-symbols-outlined text-headline-md shrink-0" aria-hidden="true">
          error
        </span>
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md">{title}</span>
          <p className="font-body text-body-sm">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center min-h-[36px] px-gutter-md py-gutter-xs rounded bg-light-surface-container-lowest text-light-on-error-container border border-light-error/30 font-label text-label-sm hover:opacity-90 transition-opacity"
        >
          Retry
        </button>
      )}
    </div>
  );
}
