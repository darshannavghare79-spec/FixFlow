import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react';
import { validateImageFile } from '@/lib/validators';

interface ImageDropzoneProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  label?: string;
  helperText?: string;
  disabled?: boolean;
}

export function ImageDropzone({
  file,
  onFileChange,
  label = 'Click to upload a photo or drag it here',
  helperText = 'JPG, PNG, or WebP up to 10 MB',
  disabled = false,
}: ImageDropzoneProps) {
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      setPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const handleSelectedFile = (candidate: File | null) => {
    if (!candidate) return;
    const validationError = validateImageFile(candidate);
    if (validationError) {
      setError(validationError);
      onFileChange(null);
      return;
    }
    setError(null);
    onFileChange(candidate);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    handleSelectedFile(selected);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    const dropped = e.dataTransfer.files?.[0] ?? null;
    handleSelectedFile(dropped);
  };

  return (
    <div className="flex flex-col gap-gutter-sm">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col items-center justify-center gap-gutter-sm p-gutter-xl rounded-md border-2 border-dashed transition-colors duration-state-change ${
          disabled
            ? 'opacity-60 cursor-not-allowed border-light-outline-variant bg-light-surface-container-low/40'
            : isDragging
              ? 'border-accent bg-accent-container/30 cursor-pointer'
              : 'border-light-outline-variant bg-light-surface-container-low/50 cursor-pointer hover:border-accent hover:bg-accent-container/20'
        }`}
      >
        <span className="w-12 h-12 rounded-full bg-accent-container text-on-accent-container flex items-center justify-center">
          <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
            add_a_photo
          </span>
        </span>
        <span className="font-label text-label-lg text-light-primary text-center">{label}</span>
        <span className="font-body text-body-sm text-light-on-surface-variant text-center">
          {helperText}
        </span>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={disabled}
          onChange={handleInputChange}
          className="sr-only"
        />
      </label>

      {error && (
        <p role="alert" className="font-body text-body-sm text-light-error">
          {error}
        </p>
      )}

      {file && (
        <div className="rounded bg-light-surface-container-low border border-light-outline-variant/60 p-gutter-md flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={file.name}
                className="w-12 h-12 rounded object-cover border border-light-outline-variant/60 shrink-0"
              />
            ) : (
              <span className="w-12 h-12 rounded bg-accent-container text-on-accent-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                  photo_camera
                </span>
              </span>
            )}
            <div className="flex flex-col min-w-0">
              <span className="font-label text-label-md text-light-on-surface truncate">
                {file.name}
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                {(file.size / 1024 / 1024).toFixed(2)} MB
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              setError(null);
              onFileChange(null);
            }}
            className="font-label text-label-md text-light-error hover:underline shrink-0 disabled:opacity-50"
          >
            Remove
          </button>
        </div>
      )}
    </div>
  );
}
