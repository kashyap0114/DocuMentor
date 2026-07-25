import React, { useRef } from 'react';
import { 
  FileText, 
  UploadCloud, 
  CheckCircle2, 
  Clock, 
  AlertCircle, 
  Loader2, 
  Trash2,
  MessageSquare,
  Plus
} from 'lucide-react';
import type { DocumentItem, ChatSession } from '../lib/api';

interface SidebarProps {
  documents: DocumentItem[];
  sessions: ChatSession[];
  selectedDocId: string | null;
  selectedChatId: string | null;
  onSelectDoc: (id: string) => void;
  onSelectChat: (id: string) => void;
  onNewChat: () => void;
  onFileUpload: (file: File) => void;
  onDeleteDoc: (id: string) => void;
  isUploading: boolean;
}

export const Sidebar: React.FC<SidebarProps> = ({
  documents,
  sessions,
  selectedDocId,
  selectedChatId,
  onSelectDoc,
  onSelectChat,
  onNewChat,
  onFileUpload,
  onDeleteDoc,
  isUploading,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onFileUpload(e.target.files[0]);
      // Reset input value so selecting the same file again triggers onChange reliably
      e.target.value = '';
    }
  };

  const renderStatusIcon = (status: DocumentItem['status']) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />;
      case 'processing':
        return <Loader2 className="w-3.5 h-3.5 text-amber-500 animate-spin shrink-0" />;
      case 'pending':
        return <Clock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />;
      case 'failed':
        return <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />;
    }
  };

  // Filter chat sessions associated with the active document
  const docSessions = sessions.filter(s => s.document_id === selectedDocId);

  return (
    <aside className="w-64 bg-zinc-950 border-r border-zinc-800/80 flex flex-col h-screen select-none shrink-0">
      {/* Brand Header with Aesthetic Custom SVG Logo */}
      <div className="h-16 border-b border-zinc-800/80 px-4 flex items-center justify-between shrink-0 bg-zinc-950/50 backdrop-blur">
        <div className="flex items-center space-x-3">
          <div className="relative flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-tr from-emerald-500 via-teal-500 to-cyan-400 p-[1px] shadow-[0_0_15px_rgba(16,185,129,0.25)] shrink-0">
            <div className="w-full h-full bg-zinc-950 rounded-[11px] flex items-center justify-center relative overflow-hidden group">
              <div className="absolute inset-0 bg-gradient-to-tr from-emerald-500/20 via-transparent to-cyan-500/10" />
              <svg className="w-4 h-4 text-emerald-400 relative z-10 transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/>
                <polyline points="14 2 14 8 20 8"/>
                <circle cx="11.5" cy="14" r="1.5" fill="currentColor"/>
                <path d="M11.5 12v-1"/>
              </svg>
            </div>
          </div>
          <div className="flex flex-col">
            <span className="font-bold text-sm tracking-tight bg-gradient-to-r from-white via-zinc-200 to-zinc-400 bg-clip-text text-transparent">
              DocuMENTOR
            </span>
            <span className="text-[9px] font-mono text-emerald-400/80 tracking-widest uppercase -mt-0.5">
              AI Intelligence
            </span>
          </div>
        </div>

        <span className="text-[10px] font-mono bg-zinc-900 border border-zinc-800 text-zinc-400 px-1.5 py-0.5 rounded">
          v2.0
        </span>
      </div>

      {/* Upload Button Section */}
      <div className="p-4 border-b border-zinc-800/80 shrink-0">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          accept=".pdf,.txt,.md,.csv"
          className="hidden"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          className="w-full bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 text-zinc-200 hover:text-white font-medium py-2.5 px-3 rounded-xl text-xs transition-all flex items-center justify-center space-x-2 shadow-sm disabled:opacity-50 active:scale-[0.98]"
        >
          {isUploading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-zinc-400" />
              <span>Uploading...</span>
            </>
          ) : (
            <>
              <UploadCloud className="w-4 h-4 text-zinc-400" />
              <span>Upload Document</span>
            </>
          )}
        </button>
      </div>

      {/* Scrollable Container for Knowledge Base & Chat Sessions */}
      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-4 min-h-0">
        {/* Document List Section */}
        <div>
          <div className="px-2 py-1.5 flex items-center justify-between text-[11px] font-mono text-zinc-500 uppercase tracking-wider">
            <span>Knowledge Base</span>
            <span>{documents.length}</span>
          </div>

          <div className="space-y-1 mt-1">
            {documents.length === 0 ? (
              <div className="text-center py-6 px-2 space-y-1">
                <FileText className="w-6 h-6 text-zinc-700 mx-auto stroke-[1.5]" />
                <p className="text-xs text-zinc-500 font-medium">No documents yet</p>
              </div>
            ) : (
              documents.map((doc) => {
                const isSelected = doc.id === selectedDocId;
                return (
                  <div
                    key={doc.id}
                    onClick={() => onSelectDoc(doc.id)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-all group ${
                      isSelected
                        ? 'bg-zinc-800 text-white font-semibold shadow-sm'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/60'
                    }`}
                  >
                    <div className="flex items-center space-x-2 min-w-0 flex-1 mr-2">
                      <FileText
                        className={`w-3.5 h-3.5 shrink-0 transition-colors ${
                          isSelected ? 'text-white' : 'text-zinc-500 group-hover:text-zinc-300'
                        }`}
                      />
                      <span className="truncate">{doc.filename}</span>
                    </div>

                    <div className="flex items-center space-x-1.5 shrink-0">
                      {renderStatusIcon(doc.status)}
                      <button
                        type="button"
                        title="Delete document"
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteDoc(doc.id);
                        }}
                        className="p-1 rounded hover:bg-rose-950/60 text-zinc-600 hover:text-rose-400 transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Chat Sessions Section */}
        {selectedDocId && (
          <div className="border-t border-zinc-900 pt-3">
            <div className="px-2 py-1 flex items-center justify-between text-[11px] font-mono text-zinc-500 uppercase tracking-wider">
              <span>Conversations</span>
              <button
                type="button"
                onClick={onNewChat}
                title="New Chat Session"
                className="p-1 hover:bg-zinc-800 rounded text-zinc-400 hover:text-white transition"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-1 mt-1">
              {docSessions.length === 0 ? (
                <p className="text-[11px] text-zinc-600 px-2 py-2 font-mono">No chat threads yet.</p>
              ) : (
                docSessions.map((session) => {
                  const isChatSelected = session.id === selectedChatId;
                  return (
                    <div
                      key={session.id}
                      onClick={() => onSelectChat(session.id)}
                      className={`w-full flex items-center space-x-2 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-all ${
                        isChatSelected
                          ? 'bg-zinc-800/80 text-white border border-zinc-700/60 shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-900/40'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5 shrink-0 text-zinc-500" />
                      <span className="truncate flex-1">{session.title}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Simplified Security Footer Badge */}
      <div className="p-3 border-t border-zinc-900 bg-zinc-950/50 text-[10px] font-mono text-zinc-500 flex items-center justify-center space-x-2 shrink-0">
        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
        <span className="tracking-wider">SYSTEM ONLINE</span>
      </div>
    </aside>
  );
};