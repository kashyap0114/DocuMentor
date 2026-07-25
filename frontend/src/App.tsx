import { useState, useEffect, useRef } from 'react';
import { documentService, aiService, type DocumentItem, type ChatSource, type ChatSession } from './lib/api';
import { Sidebar } from './components/Sidebar';
import { LoginModal } from './components/LoginModal';
import { 
  Send, 
  Bot, 
  BookOpen, 
  FileText, 
  ArrowRight, 
  UploadCloud, 
  Cpu, 
  CheckCircle, 
  LogOut, 
  Sparkles, 
  Layers, 
  HelpCircle, 
  FileCheck, 
  ExternalLink, 
  Columns 
} from 'lucide-react';
import { QuizTab, type QuizData } from './components/QuizTab';
import { PdfSplitViewer } from './components/PdfSplitViewer';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  sources?: ChatSource[];
}

interface Flashcard {
  question: string;
  answer: string;
}

export function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem('documentor_jwt'));
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'summary' | 'flashcards' | 'quiz'>('chat');
  
  const [messages, setMessages] = useState<Message[]>([]);
  const [query, setQuery] = useState<string>('');
  const [isThinking, setIsThinking] = useState<boolean>(false);

  // Split-screen PDF viewer & Bounding Box Highlighting states
  const [isSplitScreen, setIsSplitScreen] = useState<boolean>(false);
  const [targetCitedPage, setTargetCitedPage] = useState<number | null>(null);
  const [targetBbox, setTargetBbox] = useState<[number, number, number, number] | null>(null);

  const [summary, setSummary] = useState<string>('');
  const [isGeneratingSummary, setIsGeneratingSummary] = useState<boolean>(false);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [isGeneratingCards, setIsGeneratingCards] = useState<boolean>(false);
  const [flippedCardIndex, setFlippedCardIndex] = useState<number | null>(null);

  const [quizData, setQuizData] = useState<QuizData | null>(null);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState<boolean>(false);
  const [quizDifficulty, setQuizDifficulty] = useState<string>('medium');

  const centerFileInputRef = useRef<HTMLInputElement>(null);

  // DYNAMIC WEBPAGE TITLE INJECTION
  useEffect(() => {
    document.title = "DocuMENTOR";
  }, []);

  const handleLoginSuccess = (newToken: string) => {
    localStorage.setItem('documentor_jwt', newToken);
    setToken(newToken);
  };

  const handleLogout = () => {
    localStorage.removeItem('documentor_jwt');
    setToken(null);
    setDocuments([]);
    setSessions([]);
    setSelectedDocId(null);
    setSelectedChatId(null);
  };

  useEffect(() => {
    if (token) {
      loadDocuments();
      loadSessions();
    }
  }, [token]);

  // Poll background worker for processing documents
  useEffect(() => {
    const hasProcessingDocs = documents.some(doc => doc.status === 'processing' || doc.status === 'pending');
    
    if (isUploading || hasProcessingDocs) {
      const interval = setInterval(() => {
        loadDocuments();
      }, 2000);
      return () => clearInterval(interval);
    }
  }, [isUploading, documents]);

  // When active document switches, reset tabs and select associated chat session
  useEffect(() => {
    setSummary('');
    setFlashcards([]);
    setMessages([]);
    setQuizData(null);
    setIsSplitScreen(false);
    setTargetCitedPage(null);
    setTargetBbox(null);
    setActiveTab('chat');

    if (selectedDocId) {
      const docSessions = sessions.filter(s => s.document_id === selectedDocId);
      if (docSessions.length > 0) {
        setSelectedChatId(docSessions[0].id);
      } else {
        setSelectedChatId(null);
      }
    }
  }, [selectedDocId, sessions]);

  // When active chat session changes, load historical messages
  useEffect(() => {
    if (selectedChatId) {
      loadChatMessages(selectedChatId);
    } else {
      setMessages([]);
    }
  }, [selectedChatId]);

  const loadDocuments = async () => {
    try {
      const docs = await documentService.getDocuments();
      setDocuments(docs);
      
      if (docs.length > 0 && !selectedDocId) {
        const completedDoc = docs.find(d => d.status === 'completed') || docs[0];
        setSelectedDocId(completedDoc.id);
      }
    } catch (err) {
      console.error('Failed to load documents', err);
    }
  };

  const loadSessions = async () => {
    try {
      const chatSessions = await aiService.getSessions();
      setSessions(chatSessions);
    } catch (err) {
      console.error('Failed to load chat sessions', err);
    }
  };

  const loadChatMessages = async (chatId: string) => {
    try {
      const history = await aiService.getChatHistory(chatId);
      setMessages(history.map(msg => ({
        role: msg.role,
        content: msg.content,
        sources: msg.sources,
      })));
    } catch (err) {
      console.error('Failed to load chat messages', err);
    }
  };

  const handleCreateNewChat = async () => {
    if (!selectedDocId) return;
    try {
      const newSession = await aiService.createSession(selectedDocId, 'New Conversation');
      setSessions(prev => [newSession, ...prev]);
      setSelectedChatId(newSession.id);
      setMessages([]);
    } catch (err) {
      console.error('Failed to create new chat', err);
    }
  };

  const handleFileUpload = async (file: File) => {
    setIsUploading(true);
    try {
      const newDoc = await documentService.uploadDocument(file);
      await loadDocuments();
      setSelectedDocId(newDoc.id);
    } catch (err) {
      console.error('Upload failed', err);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    try {
      await documentService.deleteDocument(docId);
      const updatedDocs = documents.filter((d) => d.id !== docId);
      setDocuments(updatedDocs);
      
      if (selectedDocId === docId) {
        const nextCompleted = updatedDocs.find((d) => d.status === 'completed') || updatedDocs[0];
        setSelectedDocId(nextCompleted ? nextCompleted.id : null);
      }
    } catch (err) {
      console.error('Failed to delete document', err);
      loadDocuments();
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim() || !selectedDocId || isThinking) return;

    const userMessage: Message = { role: 'user', content: query };
    setMessages((prev) => [...prev, userMessage]);
    const currentQuery = query;
    setQuery('');
    setIsThinking(true);

    try {
      const response = await aiService.queryChat(
        currentQuery, 
        selectedDocId, 
        selectedChatId || undefined
      );
      
      if (!selectedChatId && response.chat_id) {
        setSelectedChatId(response.chat_id);
        await loadSessions();
      }

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: response.answer, sources: response.sources },
      ]);
    } catch (err: any) {
      const errorMsg = err.response?.data?.detail || 'An error occurred while communicating with the AI service.';
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: errorMsg },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  // Triggered when user clicks a [Page X] citation badge!
  const handleCitationJump = (pageNumber?: number, bbox?: [number, number, number, number] | null) => {
    if (pageNumber && pageNumber > 0) {
      setTargetCitedPage(null);
      setTargetBbox(null);
      setTimeout(() => {
        setTargetCitedPage(pageNumber);
        setTargetBbox(bbox || null);
        setIsSplitScreen(true);
      }, 10);
    } else {
      setTargetCitedPage(1);
      setTargetBbox(bbox || null);
      setIsSplitScreen(true);
    }
  };

  const handleGenerateSummary = async () => {
    if (!selectedDocId || summary) return;
    setIsGeneratingSummary(true);
    try {
      const res = await aiService.getSummary(selectedDocId);
      setSummary(res);
    } catch (err) {
      setSummary('Failed to generate summary. Please ensure the document is fully processed.');
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleGenerateFlashcards = async () => {
    if (!selectedDocId || flashcards.length > 0) return;
    setIsGeneratingCards(true);
    try {
      const res = await aiService.getFlashcards(selectedDocId);
      setFlashcards(res);
    } catch (err) {
      console.error('Failed to generate flashcards', err);
    } finally {
      setIsGeneratingCards(false);
    }
  };

  const handleGenerateQuiz = async (difficulty: string = 'medium') => {
    if (!selectedDocId) return;
    setIsGeneratingQuiz(true);
    setQuizDifficulty(difficulty);
    try {
      const res = await aiService.getQuiz(selectedDocId, difficulty);
      setQuizData(res);
    } catch (err) {
      console.error('Failed to generate quiz', err);
    } finally {
      setIsGeneratingQuiz(false);
    }
  };

  const renderFormattedText = (text: string) => {
    return text.split('\n').map((line, idx) => {
      const isBullet = line.trim().startsWith('* ') || line.trim().startsWith('- ');
      const content = isBullet ? line.trim().substring(2) : line;

      const parts = content.split(/(\*\*.*?\*\*)/g).map((part, pIdx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return (
            <strong key={pIdx} className="font-semibold text-white tracking-wide">
              {part.slice(2, -2)}
            </strong>
          );
        }
        return part;
      });

      if (isBullet) {
        return (
          <div key={idx} className="flex items-start space-x-2 my-1 pl-2">
            <span className="text-zinc-500 mt-0.5 select-none">•</span>
            <span className="flex-1 leading-relaxed">{parts}</span>
          </div>
        );
      }

      return (
        <div key={idx} className={`${line.trim() === '' ? 'h-3' : 'my-1 leading-relaxed'}`}>
          {parts}
        </div>
      );
    });
  };

  if (!token) {
    return <LoginModal onLoginSuccess={handleLoginSuccess} />;
  }

  const currentDoc = documents.find((d) => d.id === selectedDocId);
  const currentDocName = currentDoc?.filename;
  const isCurrentDocProcessing = currentDoc?.status === 'processing' || currentDoc?.status === 'pending';

  return (
    <div className="flex h-screen bg-zinc-950 text-zinc-100 overflow-hidden font-sans antialiased">
      <Sidebar
        documents={documents}
        sessions={sessions}
        selectedDocId={selectedDocId}
        selectedChatId={selectedChatId}
        onSelectDoc={setSelectedDocId}
        onSelectChat={setSelectedChatId}
        onNewChat={handleCreateNewChat}
        onFileUpload={handleFileUpload}
        onDeleteDoc={handleDeleteDocument}
        isUploading={isUploading}
      />

      <main className="flex-1 flex flex-col h-screen min-w-0 bg-zinc-900/20 relative">
        <header className="h-16 border-b border-zinc-800/80 bg-zinc-950/80 backdrop-blur px-6 flex items-center justify-between shrink-0 z-10">
          <div className="flex items-center space-x-3 truncate mr-4">
            <FileText className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-semibold text-zinc-200 text-sm truncate">
              {currentDocName || 'No Document Active'}
            </span>
          </div>

          <div className="flex items-center space-x-3">
            {selectedDocId && !isCurrentDocProcessing && (
              <>
                {/* Split-Screen PDF Viewer Toggle */}
                {activeTab === 'chat' && (
                  <button
                    onClick={() => setIsSplitScreen(!isSplitScreen)}
                    title={isSplitScreen ? "Close Split PDF View" : "Open Split PDF View"}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono transition flex items-center space-x-1.5 ${
                      isSplitScreen
                        ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800 font-semibold shadow-sm'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-white hover:bg-zinc-800'
                    }`}
                  >
                    <Columns className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Split PDF View</span>
                  </button>
                )}

                <div className="flex items-center space-x-1 bg-zinc-900 border border-zinc-800/80 p-1 rounded-lg text-xs font-medium shadow-inner">
                  <button
                    onClick={() => setActiveTab('chat')}
                    className={`px-3 py-1.5 rounded-md transition-all duration-200 flex items-center space-x-1.5 ${
                      activeTab === 'chat'
                        ? 'bg-zinc-800 text-white font-semibold shadow-sm border border-zinc-700/50'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Chat Assistant</span>
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab('summary');
                      handleGenerateSummary();
                    }}
                    className={`px-3 py-1.5 rounded-md transition-all duration-200 flex items-center space-x-1.5 ${
                      activeTab === 'summary'
                        ? 'bg-zinc-800 text-white font-semibold shadow-sm border border-zinc-700/50'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
                    }`}
                  >
                    <FileCheck className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Executive Summary</span>
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab('flashcards');
                      handleGenerateFlashcards();
                    }}
                    className={`px-3 py-1.5 rounded-md transition-all duration-200 flex items-center space-x-1.5 ${
                      activeTab === 'flashcards'
                        ? 'bg-zinc-800 text-white font-semibold shadow-sm border border-zinc-700/50'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Study Cards</span>
                  </button>

                  <button
                    onClick={() => {
                      setActiveTab('quiz');
                      if (!quizData) handleGenerateQuiz('medium');
                    }}
                    className={`px-3 py-1.5 rounded-md transition-all duration-200 flex items-center space-x-1.5 ${
                      activeTab === 'quiz'
                        ? 'bg-zinc-800 text-white font-semibold shadow-sm border border-zinc-700/50'
                        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/40'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Assessment Quiz</span>
                  </button>
                </div>
              </>
            )}

            <button
              onClick={handleLogout}
              title="Log out"
              className="p-2 text-zinc-400 hover:text-white hover:bg-zinc-900 border border-transparent hover:border-zinc-800 rounded-lg transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Content Layout Area */}
        {isUploading || isCurrentDocProcessing ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 animate-[fadeIn_0.3s_ease-out] select-none">
            <div className="max-w-md w-full bg-zinc-950 border border-zinc-800/80 p-8 rounded-2xl shadow-2xl space-y-6 text-center relative overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/[0.02] to-transparent animate-pulse" />
              
              <div className="w-14 h-14 bg-zinc-900 border border-zinc-800 rounded-2xl flex items-center justify-center mx-auto relative shadow-inner">
                <Cpu className="w-7 h-7 text-white animate-pulse" />
                <div className="absolute -top-1 -right-1 w-3 h-3 bg-emerald-500 rounded-full animate-ping" />
              </div>

              <div className="space-y-1">
                <h3 className="text-base font-semibold text-zinc-100">AI Vector Ingestion Running</h3>
                <p className="text-xs text-zinc-400 leading-relaxed font-mono">
                  Celery background worker is chunking text & attaching 1-indexed page metadata in Qdrant.
                </p>
              </div>

              <div className="space-y-2 pt-2">
                <div className="w-full bg-zinc-900 h-1.5 rounded-full overflow-hidden border border-zinc-800">
                  <div className="bg-white h-full w-1/2 rounded-full animate-[pulse_1s_ease-in-out_infinite] translate-x-full duration-1000" />
                </div>
                <div className="flex justify-between text-[10px] font-mono text-zinc-500">
                  <span>MODEL: GEMINI-3.1-FLASH-LITE</span>
                  <span className="text-zinc-300 animate-pulse">3,072 DIMS</span>
                </div>
              </div>
            </div>
          </div>
        ) : !selectedDocId ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 animate-[fadeIn_0.5s_ease-out] select-none">
            <input
              type="file"
              ref={centerFileInputRef}
              onChange={(e) => e.target.files?.[0] && handleFileUpload(e.target.files[0])}
              accept=".pdf,.txt,.md"
              className="hidden"
            />
            
            <div 
              onClick={() => centerFileInputRef.current?.click()}
              className="max-w-md w-full bg-zinc-950/80 hover:bg-zinc-950 border-2 border-dashed border-zinc-800 hover:border-zinc-500 p-10 rounded-2xl transition-all duration-300 flex flex-col items-center text-center cursor-pointer group shadow-[0_0_50px_rgba(0,0,0,0.5)] hover:shadow-[0_0_30px_rgba(255,255,255,0.03)] hover:-translate-y-1"
            >
              <div className="w-16 h-16 bg-zinc-900 group-hover:bg-zinc-800 border border-zinc-800 group-hover:border-zinc-700 rounded-2xl flex items-center justify-center text-zinc-400 group-hover:text-white transition-all duration-300 mb-5 shadow-sm group-hover:scale-110">
                <UploadCloud className="w-8 h-8 transition-transform group-hover:-translate-y-0.5 duration-300" />
              </div>

              <h3 className="text-lg font-bold text-zinc-100 group-hover:text-white transition">
                Upload Document to Begin
              </h3>
              <p className="text-xs text-zinc-400 max-w-xs mt-1.5 leading-relaxed">
                Drop your PDF, Markdown, or TXT file here to unlock RAG chat, automated summaries, and study flashcards.
              </p>

              <div className="mt-6 px-4 py-2 bg-white text-zinc-950 text-xs font-semibold rounded-lg transition-transform group-hover:scale-105 duration-200 shadow-md">
                Select File from Computer
              </div>

              <div className="mt-8 flex items-center space-x-6 text-[10px] font-mono text-zinc-500 border-t border-zinc-900/80 pt-6 w-full justify-center">
                <span className="flex items-center"><CheckCircle className="w-3 h-3 mr-1 text-zinc-400" /> INSTANT RAG</span>
                <span className="flex items-center"><CheckCircle className="w-3 h-3 mr-1 text-zinc-400" /> CITATIONS</span>
                <span className="flex items-center"><CheckCircle className="w-3 h-3 mr-1 text-zinc-400" /> 100% PRIVATE</span>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* TAB 1: CHAT ASSISTANT (WITH SPLIT-SCREEN PDF CAPABILITY) */}
            {activeTab === 'chat' && (
              <div className="flex-1 flex overflow-hidden w-full h-full relative">
                {/* Left side: Chat History Column */}
                <div className={`flex flex-col h-full transition-all duration-300 ${isSplitScreen ? 'w-1/2 border-r border-zinc-800' : 'w-full'}`}>
                  <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {messages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center max-w-sm mx-auto space-y-3 select-none animate-[fadeIn_0.3s_ease-out]">
                        <div className="w-10 h-10 bg-zinc-900 border border-zinc-800 rounded-lg flex items-center justify-center text-zinc-400 mb-1 shadow-sm">
                          <Bot className="w-5 h-5" />
                        </div>
                        <h3 className="text-sm font-semibold text-zinc-200">Document Intelligence Ready</h3>
                        <p className="text-xs text-zinc-400 leading-relaxed">
                          Ask questions in plain English to extract data, compare sections, or synthesize findings from this document.
                        </p>
                        <div className="pt-2 flex flex-col w-full space-y-1.5">
                          <button
                            onClick={() => setQuery('Provide a high-level summary of the main arguments in this document.')}
                            className="text-left text-xs bg-zinc-900/60 hover:bg-zinc-900 border border-zinc-800/80 px-3 py-2.5 rounded text-zinc-300 transition-all flex items-center justify-between group hover:border-zinc-700"
                          >
                            <span className="truncate">"Provide a high-level summary..."</span>
                            <ArrowRight className="w-3.5 h-3.5 text-zinc-600 group-hover:text-zinc-400 group-hover:translate-x-0.5 transition shrink-0" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      messages.map((msg, index) => (
                        <div
                          key={index}
                          className={`flex gap-3.5 transition-all duration-300 animate-[fadeIn_0.3s_ease-out] ${
                            msg.role === 'user' ? 'ml-auto flex-row-reverse max-w-xl' : 'mr-auto max-w-3xl'
                          }`}
                        >
                          <div
                            className={`w-7 h-7 rounded flex items-center justify-center shrink-0 text-xs font-bold shadow-sm ${
                              msg.role === 'user' ? 'bg-white text-zinc-950' : 'bg-zinc-800 border border-zinc-700 text-zinc-300'
                            }`}
                          >
                            {msg.role === 'user' ? 'U' : <Bot className="w-3.5 h-3.5" />}
                          </div>

                          <div className={`space-y-2 min-w-0 ${msg.role === 'user' ? 'w-fit ml-auto' : 'flex-1'}`}>
                            <div
                              className={`p-4 rounded-xl text-xs leading-relaxed shadow-sm ${
                                msg.role === 'user'
                                  ? 'bg-zinc-800 text-white border border-zinc-700/80 w-fit ml-auto'
                                  : 'bg-zinc-950/90 border border-zinc-800/80 text-zinc-300'
                              }`}
                            >
                              {msg.role === 'assistant' ? renderFormattedText(msg.content) : msg.content}
                            </div>

                            {/* INTERACTIVE CITATION BADGES WITH INSTANT PAGE & BOUNDING BOX JUMPS */}
                            {msg.sources && msg.sources.length > 0 && (
                              <div className="bg-zinc-950/80 border border-zinc-800/80 p-3 rounded-xl space-y-2 animate-[fadeIn_0.4s_ease-out]">
                                <div className="flex items-center justify-between text-[11px] font-medium text-zinc-400">
                                  <div className="flex items-center space-x-1.5">
                                    <BookOpen className="w-3 h-3 text-emerald-400" />
                                    <span>Verified Evidence ({msg.sources.length})</span>
                                  </div>
                                  <span className="text-[10px] font-mono text-zinc-500">Click to jump in PDF</span>
                                </div>

                                <div className="grid gap-1.5 pt-0.5">
                                  {msg.sources.map((src, i) => {
                                    const pageNum = src.metadata?.page_number || src.metadata?.page || src.metadata?.page_num;
                                    const bbox = src.metadata?.bbox || null;
                                    return (
                                      <div
                                        key={i}
                                        onClick={() => handleCitationJump(pageNum, bbox)}
                                        className="text-[11px] text-zinc-300 bg-zinc-900/90 hover:bg-zinc-900 p-2.5 rounded-lg border border-zinc-800 hover:border-emerald-600/60 leading-normal font-mono transition-all cursor-pointer group flex items-start justify-between gap-3 shadow-sm"
                                      >
                                        <div className="flex items-center space-x-2 shrink-0">
                                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-950/90 text-emerald-300 border border-emerald-800 group-hover:bg-emerald-900 transition">
                                            Page {pageNum || 1}
                                          </span>
                                        </div>

                                        <span className="truncate flex-1 text-zinc-400 group-hover:text-zinc-200 transition">
                                          "{src.content}"
                                        </span>

                                        <ExternalLink className="w-3 h-3 text-zinc-600 group-hover:text-emerald-400 transition shrink-0 mt-0.5" />
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}

                    {isThinking && (
                      <div className="flex gap-3.5 max-w-3xl mr-auto items-center animate-[fadeIn_0.2s_ease-out]">
                        <div className="w-7 h-7 rounded bg-zinc-800 border border-zinc-700 flex items-center justify-center shadow-sm">
                          <Bot className="w-3.5 h-3.5 text-zinc-400 animate-pulse" />
                        </div>
                        <div className="text-xs text-zinc-500 font-mono animate-pulse">Scanning 3,072-dim vector index & page tags...</div>
                      </div>
                    )}
                  </div>

                  <div className="p-4 border-t border-zinc-800/80 bg-zinc-950/90 backdrop-blur shrink-0 z-10">
                    <form onSubmit={handleSendMessage} className="max-w-3xl mx-auto flex gap-2">
                      <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={selectedDocId ? 'Query this document...' : 'Select a document first'}
                        disabled={!selectedDocId || isThinking}
                        className="flex-1 bg-zinc-900/90 border border-zinc-800 rounded-xl px-4 py-3 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-zinc-600 transition disabled:opacity-50 shadow-inner"
                      />
                      <button
                        type="submit"
                        disabled={!selectedDocId || !query.trim() || isThinking}
                        className="bg-white hover:bg-zinc-200 text-zinc-950 font-medium px-5 py-3 rounded-xl transition-all active:scale-95 flex items-center justify-center disabled:opacity-50 shrink-0 text-xs shadow-sm"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </div>
                </div>

                {/* Right side: Split-Screen PDF Viewer Column */}
                {isSplitScreen && selectedDocId && (
                  <div className="w-1/2 h-full">
                    <PdfSplitViewer
                      documentId={selectedDocId}
                      targetPage={targetCitedPage}
                      targetBbox={targetBbox}
                      onClose={() => setIsSplitScreen(false)}
                    />
                  </div>
                )}
              </div>
            )}

            {activeTab === 'summary' && (
              <div className="flex-1 overflow-y-auto p-8 max-w-3xl mx-auto w-full animate-[fadeIn_0.3s_ease-out]">
                <div className="border-b border-zinc-800 pb-4 mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-100">Executive Briefing</h2>
                    <p className="text-xs text-zinc-400 mt-0.5">Synthesized overview generated by Gemini 3.1 Flash Lite</p>
                  </div>
                  <span className="text-[10px] font-mono bg-zinc-900 border border-zinc-800 px-2 py-1 rounded text-zinc-400">
                    STRUCTURED RAG BRIEF
                  </span>
                </div>

                {isGeneratingSummary ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="w-6 h-6 border-2 border-zinc-600 border-t-white rounded-full animate-spin mx-auto" />
                    <p className="text-xs text-zinc-500 font-mono">Synthesizing document structure & core findings...</p>
                  </div>
                ) : (
                  <div className="bg-zinc-950 border border-zinc-800/80 p-6 rounded-xl text-xs leading-relaxed text-zinc-300 font-sans shadow-sm">
                    {summary ? renderFormattedText(summary) : 'No summary generated yet.'}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'flashcards' && (
              <div className="flex-1 overflow-y-auto p-8 max-w-4xl mx-auto w-full animate-[fadeIn_0.3s_ease-out]">
                <div className="border-b border-zinc-800 pb-4 mb-6 flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold text-zinc-100">Knowledge Retention Cards</h2>
                    <p className="text-xs text-zinc-400 mt-0.5">Click any card to flip between question and verified answer</p>
                  </div>
                  {flashcards.length > 0 && (
                    <span className="text-xs font-mono bg-zinc-900 border border-zinc-800 px-2.5 py-1 rounded text-zinc-300 font-medium">
                      {flashcards.length} Cards Generated
                    </span>
                  )}
                </div>

                {isGeneratingCards ? (
                  <div className="py-16 text-center space-y-3">
                    <div className="w-6 h-6 border-2 border-zinc-600 border-t-white rounded-full animate-spin mx-auto" />
                    <p className="text-xs text-zinc-500 font-mono">Extracting high-priority Q&A pairs...</p>
                  </div>
                ) : flashcards.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-16 font-mono">No flashcards available for this document.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {flashcards.map((card, idx) => {
                      const isFlipped = flippedCardIndex === idx;
                      return (
                        <div
                          key={idx}
                          onClick={() => setFlippedCardIndex(isFlipped ? null : idx)}
                          className="h-44 bg-zinc-950 border border-zinc-800/80 hover:border-zinc-600 p-5 rounded-xl cursor-pointer transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between group select-none relative overflow-hidden shadow-sm"
                        >
                          <div className="text-[10px] font-mono text-zinc-500 uppercase tracking-wider flex justify-between items-center">
                            <span>{isFlipped ? 'Verified Answer' : `Concept Prompt #${idx + 1}`}</span>
                            <span className="text-zinc-600 group-hover:text-zinc-300 transition">Click to flip</span>
                          </div>
                          
                          <div className="my-auto text-xs font-medium text-zinc-200 leading-relaxed line-clamp-4">
                            {isFlipped ? card.answer : card.question}
                          </div>

                          <div className="h-0.5 w-full bg-zinc-900 rounded overflow-hidden">
                            <div className={`h-full bg-white transition-all duration-300 ease-out ${isFlipped ? 'w-full' : 'w-0'}`} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'quiz' && (
              <QuizTab
                documentId={selectedDocId || ''}
                quizData={quizData}
                isGenerating={isGeneratingQuiz}
                onGenerateQuiz={handleGenerateQuiz}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}

export default App;