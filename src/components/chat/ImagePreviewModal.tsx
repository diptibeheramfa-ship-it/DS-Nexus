import React, { useEffect, useState } from "react";
import { X, Download, ExternalLink, ZoomIn, ZoomOut, RotateCcw, ImageIcon } from "lucide-react";
import { safeDownloadAttachment, safeOpenInNewTab } from "../../utils/attachmentUtils";

interface ImagePreviewModalProps {
  isOpen: boolean;
  imageUrl: string;
  imageName?: string;
  onClose: () => void;
}

const ImagePreviewContent: React.FC<{
  imageUrl: string;
  imageName: string;
  onClose: () => void;
}> = ({ imageUrl, imageName, onClose }) => {
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const zoomIn = () => setScale((s) => Math.min(3, s + 0.25));
  const zoomOut = () => setScale((s) => Math.max(0.5, s - 0.25));
  const resetZoom = () => setScale(1);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-200 select-none"
      onClick={onClose}
    >
      {/* Top Action Header */}
      <div
        className="w-full h-14 px-4 sm:px-6 flex items-center justify-between bg-slate-900/60 border-b border-white/10 shrink-0 text-white z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 min-w-0 pr-4">
          <div className="size-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
            <ImageIcon className="size-4 text-indigo-400" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs sm:text-sm font-semibold truncate text-white">{imageName}</h4>
            <p className="text-[10px] text-slate-400 hidden sm:block">Click outside or press Esc to close</p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden sm:flex items-center gap-1 bg-white/10 rounded-lg p-0.5 border border-white/10">
            <button
              type="button"
              onClick={zoomOut}
              className="p-1.5 hover:bg-white/10 rounded-md text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="size-3.5" />
            </button>
            <span className="text-[11px] font-mono px-1 text-slate-300 min-w-10 text-center">
              {Math.round(scale * 100)}%
            </span>
            <button
              type="button"
              onClick={zoomIn}
              className="p-1.5 hover:bg-white/10 rounded-md text-slate-300 hover:text-white transition-colors cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="size-3.5" />
            </button>
            {scale !== 1 && (
              <button
                type="button"
                onClick={resetZoom}
                className="p-1.5 hover:bg-white/10 rounded-md text-slate-300 hover:text-white transition-colors cursor-pointer"
                title="Reset Zoom"
              >
                <RotateCcw className="size-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => safeDownloadAttachment(imageUrl, imageName)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/15 transition-all cursor-pointer shadow-xs active:scale-95"
            title="Download image"
          >
            <Download className="size-3.5" />
            <span className="hidden sm:inline">Download</span>
          </button>

          <button
            type="button"
            onClick={() => safeOpenInNewTab(imageUrl)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white transition-all cursor-pointer shadow-xs active:scale-95"
            title="Open in new browser tab"
          >
            <ExternalLink className="size-3.5" />
            <span className="hidden sm:inline">Full Tab</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-rose-500/80 text-white transition-colors cursor-pointer ml-1"
            title="Close viewer (Esc)"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* Main Image Display */}
      <div
        className="flex-1 overflow-auto flex items-center justify-center p-4 sm:p-8"
        onClick={onClose}
      >
        <img
          src={imageUrl}
          alt={imageName}
          onClick={(e) => e.stopPropagation()}
          style={{ transform: `scale(${scale})`, transition: "transform 0.15s ease-out" }}
          className="max-h-[82vh] max-w-[92vw] object-contain rounded-xl shadow-2xl border border-white/10 transition-transform select-none cursor-default"
        />
      </div>
    </div>
  );
};

const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({
  isOpen,
  imageUrl,
  imageName = "Attached Image",
  onClose,
}) => {
  if (!isOpen || !imageUrl) return null;
  return <ImagePreviewContent key={imageUrl} imageUrl={imageUrl} imageName={imageName} onClose={onClose} />;
};

export default ImagePreviewModal;
