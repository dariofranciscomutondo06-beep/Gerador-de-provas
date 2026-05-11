/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useRef, useMemo } from 'react';
import { generateExam } from './lib/gemini';
import ReactMarkdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import rehypeRaw from 'rehype-raw';
import { motion } from 'motion/react';
import { 
  ClipboardCopy, 
  BookOpen, 
  FileText, 
  Settings2, 
  Loader2, 
  CheckCircle2,
  AlertCircle,
  Download,
  Upload,
  Search,
  Eye,
  X
} from 'lucide-react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import html2pdf from 'html2pdf.js';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [topic, setTopic] = useState('');
  const [schoolName, setSchoolName] = useState('Escola Secundária Santo Eusébio de Inhassoro');
  const [subject, setSubject] = useState('');
  const [sourceContent, setSourceContent] = useState('');
  const [importedContent, setImportedContent] = useState('');
  const [importedFileName, setImportedFileName] = useState<string | null>(null);
  const [mode, setMode] = useState<'topic' | 'import'>('topic');
  const [quantity, setQuantity] = useState(10);
  const [grade, setGrade] = useState('12ª Classe');
  const [isBold, setIsBold] = useState(true);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [examContent, setExamContent] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  
  const previewRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = (file: File) => {
    // Limit file size to 20MB
    if (file.size > 20 * 1024 * 1024) {
      setError('O arquivo é muito grande. Por favor, carregue um arquivo com menos de 20MB.');
      return;
    }

    setImportedFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result;
      if (typeof text === 'string') {
        setImportedContent(text);
        setError(null);
      }
    };
    reader.onerror = () => {
      setError('Erro ao ler o arquivo.');
    };
    reader.readAsText(file);
  };

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFileUpload(file);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileUpload(file);
  };

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const clearImport = () => {
    setImportedContent('');
    setImportedFileName(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const effectiveContent = mode === 'import' ? (importedContent || sourceContent) : '';
    
    if (mode === 'topic' && !topic) return;
    if (mode === 'import' && !effectiveContent) return;

    setIsGenerating(true);
    setGenerationProgress(0);
    setError(null);
    setExamContent('');

    // Calculate estimated duration based on complexity
    const baseSeconds = 10;
    const perQuestionSeconds = 2;
    const perCharSeconds = (effectiveContent.length / 2000);
    const totalEstimatedSeconds = Math.max(15, Math.min(120, baseSeconds + (quantity * perQuestionSeconds) + perCharSeconds));

    // Simulate progress
    const startTime = Date.now();
    const progressInterval = setInterval(() => {
      const elapsedSeconds = (Date.now() - startTime) / 1000;
      
      setGenerationProgress(() => {
        // Logarithmic-like progression: starts fast, slows down significantly but never stops
        // Formula similar to progress = 100 * (1 - e^(-elapsed / estimated))
        const rawProgress = 99 * (1 - Math.pow(Math.E, -elapsedSeconds / (totalEstimatedSeconds * 0.7)));
        return Math.min(99, rawProgress);
      });
    }, 200);
    
    try {
      const content = await generateExam(
        mode === 'topic' ? topic : '', 
        quantity, 
        grade, 
        mode === 'import' ? effectiveContent : undefined,
        schoolName,
        subject,
        { isBold, isItalic, isUnderline }
      );
      setGenerationProgress(100);
      setExamContent(content);
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Erro ao gerar a prova. Verifique sua chave de API ou conexão.');
    } finally {
      clearInterval(progressInterval);
      setIsGenerating(false);
      // Removed the 1s delay reset to allow user to see 100% briefly before content displays
    }
  };

  const estimatedTimeText = useMemo(() => {
    const base = 10;
    const qTime = quantity * 2;
    const currentCont = mode === 'import' ? (importedContent || sourceContent) : '';
    const cTime = Math.floor(currentCont.length / 1000); // 1s per 1000 chars roughly
    const total = Math.max(15, base + qTime + cTime);
    
    if (total <= 45) return "Cerca de 30 segundos...";
    if (total <= 90) return "Cerca de 1 minuto...";
    return `Cerca de ${Math.floor(total/60)} a ${Math.floor(total/60) + 1} minutos...`;
  }, [quantity, mode, importedContent, sourceContent]);

  const copyToClipboard = () => {
    if (!examContent) return;
    navigator.clipboard.writeText(examContent);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async () => {
    if (!examContent || !previewRef.current) return;
    
    setIsDownloading(true);
    setError(null);
    try {
      const element = previewRef.current;
      const fileName = mode === 'topic' ? (topic || 'Prova') : 'Prova_Importada';
      
      const opt = {
        margin: [10, 10, 10, 10],
        filename: `${fileName.replace(/\s+/g, '_')}.pdf`,
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { 
          scale: 1.5, 
          useCORS: true, 
          letterRendering: true,
          scrollX: 0,
          scrollY: 0,
          windowWidth: document.documentElement.offsetWidth
        },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['avoid-all', 'css', 'legacy'] }
      };

      // @ts-ignore - html2pdf might not have perfect types
      await html2pdf().from(element).set(opt).save();
    } catch (err) {
      console.error('PDF Generation Error:', err);
      setError('Erro ao gerar o PDF. O documento pode ser muito grande para o seu navegador. Tente usar a função de impressão do sistema.');
    } finally {
      setIsDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const examDisplay = useMemo(() => {
    if (!examContent) return null;
    return (
      <div 
        className="max-w-[21cm] mx-auto bg-white shadow-xl border border-slate-200 p-[1.5cm] md:p-[2.5cm] min-h-[29.7cm] relative rounded-sm transition-all duration-300 transform scale-100"
        ref={previewRef}
        id="printable-exam"
      >
        <div className="markdown-body text-[10pt] md:text-[11pt]">
          <style>{`
            .page-break { page-break-before: always; height: 0; margin: 0; padding: 0; }
            @media print {
              .page-break { display: block; page-break-before: always; }
            }
          `}</style>
          <ReactMarkdown 
            remarkPlugins={[remarkBreaks]} 
            rehypePlugins={[rehypeRaw]}
            components={{
              div: ({ node, ...props }) => {
                if (props.className === 'page-break') {
                  return <div className="page-break" />;
                }
                return <div {...props} />;
              },
              ol: ({ node, children, ...props }) => (
                <ol className="list-none p-0 m-0 space-y-10" style={{ counterReset: 'question-counter' }} {...props}>
                  <style>{`
                    #printable-exam li.relative::before {
                      content: counter(question-counter);
                      position: absolute;
                      left: 0;
                      top: 0.15rem;
                      font-size: 1.6rem;
                      font-weight: 800;
                      color: #F1F5F9;
                      line-height: 1;
                      font-family: ui-sans-serif, system-ui, sans-serif;
                      z-index: 0;
                      transition: color 0.3s ease;
                      letter-spacing: -0.05em;
                    }
                    #printable-exam li.relative {
                      list-style-type: none !important;
                    }
                    #printable-exam li.relative:hover::before {
                      color: #E2E8F0;
                    }
                    #printable-exam li.relative > p:first-child {
                      font-weight: 700;
                      font-size: 1.05em;
                      color: #1E293B;
                      position: relative;
                      z-index: 1;
                      margin-bottom: 0.75rem;
                      display: block;
                      padding-top: 0.25rem;
                    }
                  `}</style>
                  {children}
                </ol>
              ),
              li: ({ node, children, ...props }) => (
                <li className="relative pl-10 pt-4 border-t border-slate-50 group" style={{ counterIncrement: 'question-counter' }} {...props}>
                  {children}
                </li>
              )
            }}>
            {examContent}
          </ReactMarkdown>
        </div>
      </div>
    );
  }, [examContent]);

  return (
    <div className="flex flex-col md:flex-row min-h-screen bg-[#F8FAFC] font-sans">
      {/* Print Overlay for browser print */}
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #printable-exam, #printable-exam * { visibility: visible; }
          #printable-exam { 
            position: absolute; left: 0; top: 0; width: 100%; margin: 0; padding: 0; 
            box-shadow: none !important; border: none !important;
          }
          aside, header, main > div:not(#preview-container) { display: none !important; }
        }
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #E2E8F0; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #CBD5E1; }
      `}</style>
      {/* Sidebar - Settings and Input */}
      <aside className="w-full md:w-[400px] bg-white border-b md:border-b-0 md:border-r border-slate-200 flex-shrink-0 flex flex-col md:h-screen md:sticky md:top-0 overflow-hidden shadow-[0_10px_30px_-15px_rgba(0,0,0,0.1)] md:shadow-none z-30 transition-all duration-300">
        <div className="p-6 border-b border-slate-50 flex-shrink-0 bg-white/50 backdrop-blur-sm flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-100 font-bold ring-4 ring-indigo-50">
              <BookOpen size={22} />
            </div>
            <div>
              <h1 className="text-base font-extrabold text-slate-900 tracking-tight leading-none">Gerador de provas</h1>
            </div>
          </div>

          {examContent && (
            <button 
              onClick={() => setIsPreviewOpen(true)}
              className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl hover:bg-indigo-100 transition-all shadow-sm"
              title="Visualizar Prova"
            >
              <Eye size={20} />
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-7 custom-scrollbar">

        <form onSubmit={handleGenerate} className="space-y-6">
          <div className="space-y-6">
            <div>
              <label className="text-[10px] font-bold text-slate-400 tracking-widest mb-3 block">Dados do exame</label>
              <div className="space-y-3">
                <div className="relative group">
                  <input
                    type="text"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                    placeholder="Escola Santo Eusébio"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                  />
                  <FileText size={16} className="absolute left-3 top-3 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
                </div>
                <div className="relative group">
                  <input
                    type="text"
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none transition-all"
                    placeholder="Disciplina"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                  <Settings2 size={16} className="absolute left-3 top-3 text-slate-400 group-focus-within:text-indigo-500 transition-colors" />
                </div>
              </div>
            </div>

            <div className="p-1 bg-slate-100 rounded-xl flex gap-1">
              <button
                type="button"
                onClick={() => setMode('topic')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-2 py-2 text-[11px] font-bold rounded-lg transition-all",
                  mode === 'topic' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                <Search size={14} /> Tópico
              </button>
              <button
                type="button"
                onClick={() => setMode('import')}
                className={cn(
                  "flex-1 flex items-center justify-center gap-2 py-2 text-[11px] font-bold rounded-lg transition-all",
                  mode === 'import' ? "bg-white text-indigo-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                )}
              >
                <Upload size={14} /> Importar
              </button>
            </div>

            {mode === 'topic' ? (
              <div className="space-y-2 animate-in fade-in duration-300">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Assunto</label>
                <textarea
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Ex: Filosofia Moçambicana..."
                  className="w-full min-h-[100px] p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none resize-none transition-all"
                />
              </div>
            ) : (
              <div className="space-y-4 animate-in slide-in-from-top-2 duration-300">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Material Base</label>
                {!importedFileName ? (
                  <div 
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-200 rounded-xl p-6 flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30 transition-all group"
                  >
                    <Upload size={20} className="text-slate-400 group-hover:text-indigo-500" />
                    <p className="text-xs font-bold text-slate-700">Carregar TXT</p>
                  </div>
                ) : (
                  <div className="p-4 bg-indigo-50/50 border border-indigo-100 rounded-xl flex items-center justify-between">
                    <p className="text-[11px] text-slate-700 font-bold truncate pr-4">{importedFileName}</p>
                    <button onClick={clearImport} className="text-red-500"><AlertCircle size={14} /></button>
                  </div>
                )}
                {!importedFileName && (
                  <textarea
                    required
                    value={sourceContent}
                    onChange={(e) => setSourceContent(e.target.value)}
                    placeholder="Cole o texto aqui..."
                    className="w-full min-h-[120px] p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500 outline-none resize-none transition-all"
                  />
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">Classe</label>
                <select
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold outline-none"
                >
                  <option>8ª Classe</option>
                  <option>9ª Classe</option>
                  <option>10ª Classe</option>
                  <option>11ª Classe</option>
                  <option>12ª Classe</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block text-right">Questões: {quantity}</label>
                <input
                  type="range" min="5" max="40" value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3 block">Estilo</label>
              <div className="flex gap-2">
                {[{l:'B',s:isBold,f:setIsBold},{l:'I',s:isItalic,f:setIsItalic},{l:'U',s:isUnderline,f:setIsUnderline}].map(x=>(
                  <button key={x.l} type="button" onClick={()=>x.f(!x.s)}
                    className={cn("flex-1 h-10 rounded-xl text-xs font-bold border transition-all",
                    x.s ? "bg-indigo-600 border-indigo-600 text-white shadow-lg shadow-indigo-100" : "bg-white border-slate-200 text-slate-400")}>
                    {x.l}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={isGenerating || (mode === 'topic' ? !topic : !(importedContent || sourceContent))}
            className={cn(
              "w-full py-4 rounded-2xl font-black text-xs tracking-widest transition-all",
              isGenerating ? "bg-slate-100 text-slate-400" : "bg-indigo-600 text-white shadow-xl shadow-indigo-200 hover:bg-indigo-700"
            )}
          >
            {isGenerating ? "GERANDO..." : "GERAR PROVA"}
          </button>
        </form>
      </div>
    </aside>

      {/* Main Content Area / Preview */}
      <main className="flex-1 flex flex-col bg-[#FBFBFC] md:relative border-t-8 border-slate-100 md:border-t-0">
        <header className="h-16 border-b border-slate-200 bg-white/90 backdrop-blur-xl flex items-center justify-end px-6 z-20 shrink-0 md:sticky md:top-0 shadow-sm md:shadow-none">
          <div className="flex items-center gap-2">
            {examContent && (
              <>
                <button onClick={copyToClipboard} className="p-2 rounded-xl hover:bg-slate-100 text-slate-600 transition-colors">
                  {copied ? <CheckCircle2 size={16} className="text-emerald-500" /> : <ClipboardCopy size={16} />}
                </button>
                <button onClick={handleDownload} disabled={isDownloading} className="px-4 py-2 rounded-xl bg-slate-900 text-white text-[11px] font-bold shadow-md disabled:opacity-50">
                   {isDownloading ? "..." : "Baixar PDF"}
                </button>
                <button onClick={handlePrint} className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600"><BookOpen size={16} /></button>
              </>
            )}
          </div>
        </header>

        <div id="preview-container" className="flex-1 overflow-y-auto p-4 md:p-8 space-y-8 bg-slate-100/50 custom-scrollbar scroll-smooth">
          {!examContent && !isGenerating && !error ? (
              null
          ) : isGenerating ? (
              <div className="h-full flex flex-col items-center justify-center max-w-sm mx-auto">
                <Loader2 size={32} className="text-indigo-600 animate-spin mb-4" />
                <h3 className="text-sm font-bold text-slate-900">{estimatedTimeText}</h3>
                <div className="mt-4 w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                   <motion.div className="h-full bg-indigo-600" animate={{width: `${generationProgress}%`}} />
                </div>
              </div>
          ) : error ? (
              <div className="h-full flex items-center justify-center p-6 text-center">
                <div className="bg-red-50 p-6 rounded-2xl border border-red-100 max-w-xs transition-all">
                  <AlertCircle size={32} className="text-red-500 mx-auto mb-3" />
                  <p className="text-xs text-red-700 font-bold">{error}</p>
                  <button onClick={() => setError(null)} className="mt-4 text-[11px] font-black text-red-500 hover:underline">TENTAR NOVAMENTE</button>
                </div>
              </div>
          ) : (
            <div className="max-w-[850px] mx-auto mb-20 animate-in slide-in-from-bottom-4 duration-500">
               {examDisplay}
            </div>
          )}
        </div>
      </main>

      {/* Full Screen Preview Modal */}
      {isPreviewOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-8 bg-slate-900/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="absolute inset-0 cursor-zoom-out" onClick={() => setIsPreviewOpen(false)} />
          
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="w-full max-w-[900px] h-full max-h-[95vh] bg-white rounded-2xl shadow-2xl relative overflow-hidden flex flex-col z-10"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white/80 backdrop-blur-md shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center text-indigo-600 font-bold">
                  <FileText size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 leading-none">Visualização do Documento</h3>
                  <p className="text-[10px] text-slate-400 font-medium">Modo de Leitura e Foco</p>
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                <button 
                  onClick={handleDownload}
                  disabled={isDownloading}
                  className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white rounded-xl text-[10px] font-bold hover:bg-slate-800 transition-all disabled:opacity-50"
                >
                  <Download size={14} />
                  {isDownloading ? "Gerando PDF..." : "Exportar PDF"}
                </button>
                <button 
                  onClick={() => setIsPreviewOpen(false)}
                  className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-500 rounded-xl transition-all"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-4 md:p-12 bg-slate-50/50 custom-scrollbar">
              <div className="bg-white shadow-[0_4px_24px_rgba(0,0,0,0.06)] border border-slate-100 mx-auto transform origin-top">
                {examDisplay}
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </div>
  );
}
