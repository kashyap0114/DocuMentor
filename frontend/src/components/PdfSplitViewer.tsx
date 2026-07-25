import React, { useState, useEffect, useMemo } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { Loader2, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, X, FileText, AlertCircle } from 'lucide-react';

// Configure standard ES module CDN worker for React-PDF
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface PdfSplitViewerProps {
  documentId: string;
  targetPage: number | null;
  targetBbox?: [number, number, number, number] | null; // Normalized coordinates [x0, y0, x1, y1]
  onClose: () => void;
}

export const PdfSplitViewer: React.FC<PdfSplitViewerProps> = React.memo(({
  documentId,
  targetPage,
  targetBbox,
  onClose,
}) => {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState<number>(1);
  const [scale, setScale] = useState<number>(0.75);
  const [error, setError] = useState<string | null>(null);

  const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api/v1';
  const token = localStorage.getItem('documentor_jwt');

  const fileOptions = useMemo(() => ({
    url: `${API_URL}/documents/${documentId}/file`,
    httpHeaders: {
      Authorization: `Bearer ${token}`,
    },
  }), [documentId, token, API_URL]);

  useEffect(() => {
    if (targetPage && targetPage > 0) {
      setPageNumber(targetPage);
    }
  }, [targetPage]);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
    setError(null);
    if (targetPage && targetPage <= numPages && targetPage > 0) {
      setPageNumber(targetPage);
    }
  };

  const onDocumentLoadError = (err: Error) => {
    console.error('PDF load error:', err);
    setError('Failed to load document preview. Please ensure it is a valid PDF.');
  };

  return (
    <div className="w-full h-full bg-zinc-950 border-l border-zinc-800/80 flex flex-col select-none relative animate-[fadeIn_0.2s_ease-out]">
      {/* Viewer Header Controls */}
      <div className="h-14 border-b border-zinc-800/80 px-4 bg-zinc-900/50 backdrop-blur flex items-center justify-between shrink-0 z-10">
        <div className="flex items-center space-x-2 truncate">
          <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="text-xs font-mono font-semibold text-zinc-200 uppercase tracking-wider hidden md:inline">
            Evidence Verification
          </span>
          {targetPage && (
            <span className="text-[10px] font-mono bg-emerald-950 border border-emerald-800 text-emerald-300 px-2 py-0.5 rounded animate-pulse shrink-0">
              PAGE {targetPage}
            </span>
          )}
        </div>

        <div className="flex items-center space-x-2.5">
          {/* Page Navigation */}
          <div className="flex items-center space-x-1 bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-1 text-xs font-mono">
            <button
              onClick={() => setPageNumber((prev) => Math.max(1, prev - 1))}
              disabled={pageNumber <= 1}
              className="p-1 hover:text-white text-zinc-400 disabled:opacity-30 transition"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="text-zinc-300 px-1">
              {pageNumber} / {numPages || '--'}
            </span>
            <button
              onClick={() => setPageNumber((prev) => Math.min(numPages || 1, prev + 1))}
              disabled={!numPages || pageNumber >= numPages}
              className="p-1 hover:text-white text-zinc-400 disabled:opacity-30 transition"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Zoom Controls with Live Percentage Display */}
          <div className="flex items-center bg-zinc-950 border border-zinc-800 rounded-lg p-1 text-xs font-mono">
            <button
              onClick={() => setScale((prev) => Math.max(0.4, prev - 0.1))}
              className="p-1 hover:text-white text-zinc-400 transition"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            
            <button 
              onClick={() => setScale(0.75)}
              title="Click to reset zoom to 75%"
              className="px-1.5 text-[10px] text-zinc-300 hover:text-emerald-400 transition min-w-[36px] text-center"
            >
              {Math.round(scale * 100)}%
            </button>

            <button
              onClick={() => setScale((prev) => Math.min(2.0, prev + 0.1))}
              className="p-1 hover:text-white text-zinc-400 transition"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Close Split Screen */}
          <button
            onClick={onClose}
            title="Close Split View"
            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-rose-950/80 text-zinc-400 hover:text-rose-300 border border-zinc-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* PDF Rendering Canvas Area */}
      <div className="flex-1 overflow-auto p-6 flex justify-center bg-zinc-900/30 relative min-h-0">
        {error ? (
          <div className="my-auto text-center space-y-2 max-w-sm p-6 bg-zinc-950 border border-zinc-800 rounded-xl">
            <AlertCircle className="w-6 h-6 text-rose-500 mx-auto" />
            <p className="text-xs text-zinc-400 leading-relaxed font-mono">{error}</p>
          </div>
        ) : (
          <Document
            file={fileOptions}
            onLoadSuccess={onDocumentLoadSuccess}
            onLoadError={onDocumentLoadError}
            loading={
              <div className="flex flex-col items-center justify-center space-y-3 my-auto py-24">
                <Loader2 className="w-6 h-6 text-emerald-500 animate-spin" />
                <span className="text-xs font-mono text-zinc-500">Decrypting & loading PDF pages...</span>
              </div>
            }
            className="flex flex-col items-center shadow-2xl relative"
          >
            <div className="relative">
              <Page
                pageNumber={pageNumber}
                scale={scale}
                renderTextLayer={true}
                renderAnnotationLayer={true}
                className="border border-zinc-800/80 rounded-lg overflow-hidden shadow-[0_10px_30px_rgba(0,0,0,0.8)]"
              />

              {/* BOUNDING BOX HIGHLIGHT OVERLAY */}
              {targetBbox && pageNumber === targetPage && (
                <div
                  className="absolute border-2 border-emerald-400 bg-emerald-400/25 rounded-md pointer-events-none z-20 animate-pulse shadow-[0_0_20px_rgba(52,211,153,0.6)] transition-all duration-300"
                  style={{
                    left: `${targetBbox[0] * 100}%`,
                    top: `${targetBbox[1] * 100}%`,
                    width: `${Math.max((targetBbox[2] - targetBbox[0]) * 100, 8)}%`,
                    height: `${Math.max((targetBbox[3] - targetBbox[1]) * 100, 2.5)}%`,
                  }}
                />
              )}
            </div>
          </Document>
        )}
      </div>
    </div>
  );
});