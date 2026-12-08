import { useQuery } from '@tanstack/react-query';
import { createSignedStorageUrl, type FixFlowStorageBucket } from '@/lib/storage';

interface SignedStorageImageProps {
  bucket: FixFlowStorageBucket;
  path: string;
  alt: string;
  className?: string;
}

export function SignedStorageImage({
  bucket,
  path,
  alt,
  className = 'w-full max-h-72 object-cover rounded border border-light-outline-variant/60',
}: SignedStorageImageProps) {
  const { data: signedUrl, isLoading, error } = useQuery({
    queryKey: ['signed-storage-url', bucket, path],
    queryFn: () => createSignedStorageUrl(bucket, path),
    staleTime: 45 * 60 * 1000,
    retry: 1,
  });

  if (isLoading) {
    return (
      <div className="h-36 w-full rounded bg-light-surface-container-low animate-pulse flex items-center justify-center">
        <span className="font-body text-body-sm text-light-on-surface-variant">
          Loading attachment...
        </span>
      </div>
    );
  }

  if (error || !signedUrl) {
    return (
      <div className="rounded bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-md flex items-center gap-gutter-sm">
        <span className="material-symbols-outlined text-headline-md text-light-on-surface-variant" aria-hidden="true">
          broken_image
        </span>
        <span className="font-body text-body-sm text-light-on-surface-variant">
          Attachment unavailable ({path.split('/').pop()})
        </span>
      </div>
    );
  }

  return <img src={signedUrl} alt={alt} className={className} />;
}
