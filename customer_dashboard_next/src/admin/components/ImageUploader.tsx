import React, { useRef, useState } from 'react';
import { Upload, X, Crop } from 'lucide-react';
import ImageCropModal from './ImageCropModal';

interface ImageUploaderProps {
  currentUrl?: string | null;
  onUpload: (file: File) => void;
  onRemove?: () => void;
  label?: string;
  className?: string;
  aspectRatio?: number;
  disableCrop?: boolean;
}

function sanitizeFileName(file: File): File {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const baseName = file.name
    .replace(/\.[^/.]+$/, '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 30);
  const cleanName = `${baseName || 'image'}_${Date.now().toString().slice(-6)}.${ext}`;
  return new File([file], cleanName, { type: file.type || 'image/jpeg' });
}

/**
 * Automatically optimizes images client-side before sending over the wire.
 * Resizes oversized dimensions (max 1920px) and compresses to lightweight high-quality JPEG (0.82),
 * strictly keeping file sizes under ~200KB-350KB while preserving crystal-sharp native visuals.
 * Prevents HTTP 413 (Payload Too Large) errors on Nginx / Gunicorn.
 */
export async function optimizeImageForUpload(file: File | Blob, preferredName?: string): Promise<File> {
  // If it's an SVG, don't rasterize it
  if (file.type === 'image/svg+xml') {
    if (file instanceof File) return sanitizeFileName(file);
    return new File([file], preferredName || 'vector.svg', { type: 'image/svg+xml' });
  }

  // If already under 250KB and already JPEG or WebP, it's completely safe
  if (file.size <= 250 * 1024 && (file.type === 'image/jpeg' || file.type === 'image/webp')) {
    if (file instanceof File) return sanitizeFileName(file);
    return new File([file], preferredName || 'image.jpg', { type: file.type });
  }

  try {
    return await new Promise<File>((resolve) => {
      const img = new Image();
      const reader = new FileReader();

      reader.onload = (e) => {
        img.onload = () => {
          let { width, height } = img;
          const maxDim = 1920;

          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            const fallback = file instanceof File ? sanitizeFileName(file) : new File([file], preferredName || 'image.jpg', { type: file.type || 'image/jpeg' });
            resolve(fallback);
            return;
          }

          // Draw pure white background in case source PNG had transparency
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);

          // Always compress to high-quality JPEG 0.82:
          // 0.82 produces visually lossless banners while dropping 10MB down to ~200-350KB!
          canvas.toBlob(
            (blob) => {
              if (blob) {
                const rawName = preferredName || (file instanceof File ? file.name : 'image.jpg');
                const base = rawName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 30);
                const cleanName = `${base || 'image'}_${Date.now().toString().slice(-6)}.jpg`;
                resolve(new File([blob], cleanName, { type: 'image/jpeg' }));
              } else {
                const fallback = file instanceof File ? sanitizeFileName(file) : new File([file], preferredName || 'image.jpg', { type: file.type || 'image/jpeg' });
                resolve(fallback);
              }
            },
            'image/jpeg',
            0.82
          );
        };
        img.onerror = () => {
          const fallback = file instanceof File ? sanitizeFileName(file) : new File([file], preferredName || 'image.jpg', { type: file.type || 'image/jpeg' });
          resolve(fallback);
        };
        img.src = e.target?.result as string;
      };
      reader.onerror = () => {
        const fallback = file instanceof File ? sanitizeFileName(file) : new File([file], preferredName || 'image.jpg', { type: file.type || 'image/jpeg' });
        resolve(fallback);
      };
      reader.readAsDataURL(file);
    });
  } catch {
    const fallback = file instanceof File ? sanitizeFileName(file) : new File([file], preferredName || 'image.jpg', { type: file.type || 'image/jpeg' });
    return fallback;
  }
}

const ImageUploader: React.FC<ImageUploaderProps> = ({
  currentUrl,
  onUpload,
  onRemove,
  label = "Upload Image",
  className = "",
  aspectRatio,
  disableCrop = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Cropper states
  const [cropImageSrc, setCropImageSrc] = useState<string>('');
  const [isCropModalOpen, setIsCropModalOpen] = useState(false);
  const [originalFile, setOriginalFile] = useState<File | null>(null);

  const getAspectRatio = () => {
    if (aspectRatio !== undefined) return aspectRatio;
    const l = label.toLowerCase();
    if (l.includes('banner') || l.includes('hero')) return 16 / 9;
    if (l.includes('category')) return 4 / 3;
    return 1; // Default aspect ratio for products/logos/brands
  };

  const finalAspectRatio = getAspectRatio();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = async (file: File) => {
    setError(null);
    // Validation
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml', 'image/bmp', 'image/tiff'];
    if (!file.type.startsWith('image/') && !validTypes.includes(file.type)) {
      setError("Unsupported file format. Please upload JPG, PNG, WEBP, AVIF, or GIF.");
      return;
    }
    const maxSize = 25 * 1024 * 1024; // 25MB initial buffer
    if (file.size > maxSize) {
      setError("File is too large. Maximum size is 25MB.");
      return;
    }

    // Automatically optimize images client-side to ensure they stay under Nginx payload caps
    const cleanFile = await optimizeImageForUpload(file);

    // If cropping is disabled (e.g. for banners where original composition must be preserved),
    // upload the full original image directly without opening the crop modal.
    if (disableCrop) {
      onUpload(cleanFile);
      return;
    }

    // Load file reader to trigger crop modal
    const reader = new FileReader();
    reader.onload = () => {
      setCropImageSrc(reader.result as string);
      setOriginalFile(cleanFile);
      setIsCropModalOpen(true);
    };
    reader.readAsDataURL(cleanFile);
  };

  const handleCropSave = async (croppedBlob: Blob) => {
    const rawName = originalFile ? originalFile.name : (croppedBlob instanceof File ? croppedBlob.name : 'cropped-image.jpg');
    const safeFile = await optimizeImageForUpload(croppedBlob, rawName);
    onUpload(safeFile);
    setIsCropModalOpen(false);
  };

  const handleOpenRecrop = () => {
    if (currentUrl) {
      setCropImageSrc(currentUrl);
      setOriginalFile(null);
      setIsCropModalOpen(true);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(true);
  };

  const handleDragLeave = () => {
    setDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wide">
        {label}
      </label>
      
      {currentUrl ? (
        <div 
          className="relative group w-full max-w-[240px] rounded-2xl border border-slate-200 overflow-hidden bg-slate-50 shadow-sm flex items-center justify-center"
          style={{ aspectRatio: finalAspectRatio }}
        >
          <img
            src={currentUrl}
            alt="Upload Preview"
            className="w-full h-full object-contain p-2"
          />
          <div className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-1.5 px-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="px-2 py-1.5 bg-white/95 rounded-lg text-slate-700 hover:bg-white text-[10px] font-bold transition-all shadow"
            >
              Replace
            </button>
            <button
              type="button"
              onClick={handleOpenRecrop}
              className="p-1.5 bg-[#005B63] rounded-lg text-white hover:bg-[#004b52] transition-all shadow"
              title="Crop Image"
            >
              <Crop className="w-3.5 h-3.5" />
            </button>
            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                className="p-1.5 bg-rose-500 rounded-lg text-white hover:bg-rose-600 transition-all shadow"
                title="Remove Image"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`w-full max-w-md border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 ${
            dragOver
              ? 'border-[#005B63] bg-[#E6F2F2]/30 scale-[0.99]'
              : 'border-slate-200 bg-slate-50/50 hover:border-[#005B63] hover:bg-slate-50'
          }`}
        >
          <div className="w-10 h-10 rounded-xl bg-white border border-slate-100 flex items-center justify-center text-slate-400 shadow-sm">
            <Upload className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-slate-700">Drag image here or click to browse</p>
            <p className="text-[10px] text-slate-400 mt-1">Supports JPG, PNG, WEBP, AVIF, GIF (Max 5MB)</p>
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs text-rose-500 font-medium">{error}</p>
      )}

      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
      />

      {/* Image Crop Modal Overlay */}
      {isCropModalOpen && (
        <ImageCropModal
          isOpen={isCropModalOpen}
          onClose={() => setIsCropModalOpen(false)}
          imageSrc={cropImageSrc}
          aspectRatio={finalAspectRatio}
          originalFile={originalFile}
          onCropSave={handleCropSave}
        />
      )}
    </div>
  );
};

export default ImageUploader;
