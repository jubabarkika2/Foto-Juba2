import React, { useState, useEffect } from "react";
import { Mail, Send, Sparkles, User, FileText, HelpCircle, Loader2, RefreshCw, CheckCircle2, AlertTriangle, ScrollText } from "lucide-react";
import { PhotoCapture, EmailHistoryItem, AnalysisMode } from "../types";
import { motion, AnimatePresence } from "motion/react";

interface EmailFormProps {
  selectedPhoto: PhotoCapture | null;
  onSendSuccess: (historyItem: EmailHistoryItem) => void;
}

export default function EmailForm({ selectedPhoto, onSendSuccess }: EmailFormProps) {
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [isSending, setIsShutterActive] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiMessage, setAiMessage] = useState("");
  const [errorText, setErrorText] = useState<string | null>(null);
  const [successInfo, setSuccessInfo] = useState<string | null>(null);
  const [simulatedInfo, setSimulatedInfo] = useState<string | null>(null);
  const [isSavedFeedback, setIsSavedFeedback] = useState(false);

  // Recipient memory/autofill helper
  const [recentRecipients, setRecentRecipients] = useState<string[]>([]);

  useEffect(() => {
    // Load recent destinatários from localStorage
    const saved = localStorage.getItem("photo_to_email_recipients");
    if (saved) {
      try {
        setRecentRecipients(JSON.parse(saved));
      } catch (e) {
        console.warn("Could not load recipients", e);
      }
    }

    // Load default saved recipient on startup
    const savedDefault = localStorage.getItem("saved_default_recipient");
    if (savedDefault) {
      setTo(savedDefault);
      setIsSavedFeedback(true);
    }
  }, []);

  const handleSaveRecipient = () => {
    if (!to) return;
    const cleanTo = to.trim();
    localStorage.setItem("saved_default_recipient", cleanTo);
    setIsSavedFeedback(true);
    
    // Also save it to recent recipients
    const updated = [cleanTo, ...recentRecipients.filter(r => r !== cleanTo)].slice(0, 5);
    setRecentRecipients(updated);
    localStorage.setItem("photo_to_email_recipients", JSON.stringify(updated));
  };

  useEffect(() => {
    const handleDirectSend = () => {
      if (!to) {
        setErrorText("Por favor, digite um destinatário (Enviar Para) no formulário abaixo.");
        const emailFormEl = document.getElementById("email-composition-pnl");
        if (emailFormEl) {
          emailFormEl.scrollIntoView({ behavior: "smooth" });
        }
        const toInput = document.querySelector('input[type="email"]') as HTMLInputElement;
        if (toInput) {
          toInput.focus();
        }
        return;
      }

      // Auto-fill subject and body if empty to ensure smooth and instant delivery
      let finalSubject = subject;
      let finalBody = body;
      
      if (!subject) {
        finalSubject = "Foto Capturada";
        setSubject("Foto Capturada");
      }
      if (!body) {
        finalBody = selectedPhoto ? "Segue em anexo a foto selecionada." : "E-mail enviado do aplicativo.";
        setBody(selectedPhoto ? "Segue em anexo a foto selecionada." : "E-mail enviado do aplicativo.");
      }

      // Trigger standard fetch sending logic directly
      setErrorText(null);
      setSuccessInfo(null);
      setSimulatedInfo(null);
      setIsShutterActive(true);

      fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: to,
          subject: finalSubject || "Foto Capturada",
          body: finalBody || "Segue em anexo a foto selecionada.",
          image: selectedPhoto ? selectedPhoto.base64Data : null,
        }),
      })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Erro ao tentar enviar o e-mail.");
        }
        saveRecipient(to);
        const item: EmailHistoryItem = {
          id: Math.random().toString(36).substring(2, 9),
          to: to,
          subject: finalSubject || "Foto Capturada",
          timestamp: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
          success: true,
        };
        onSendSuccess(item);
        if (data.simulated) {
          setSimulatedInfo(data.message);
        } else {
          setSuccessInfo(data.message || "E-mail enviado de verdade com sucesso!");
          setSubject("");
          setBody("");
        }
      })
      .catch((err) => {
        console.error(err);
        setErrorText(`Falha ao Enviar: ${err.message || "Erro de rede ao conectar com o serviço de envio."}`);
      })
      .finally(() => {
        setIsShutterActive(false);
      });
    };

    window.addEventListener("trigger-direct-send", handleDirectSend);
    return () => window.removeEventListener("trigger-direct-send", handleDirectSend);
  }, [to, subject, body, selectedPhoto, onSendSuccess]);

  const saveRecipient = (email: string) => {
    if (!email) return;
    const cleanEmail = email.trim();
    const updated = [cleanEmail, ...recentRecipients.filter(r => r !== cleanEmail)].slice(0, 5);
    setRecentRecipients(updated);
    localStorage.setItem("photo_to_email_recipients", JSON.stringify(updated));
  };

  const handleAiAnalysis = async (mode: AnalysisMode) => {
    if (!selectedPhoto) {
      setErrorText("Para utilizar a IA, primeiro selecione ou capture uma foto!");
      return;
    }

    setIsAnalyzing(true);
    setErrorText(null);
    setSuccessInfo(null);
    setSimulatedInfo(null);

    // Dynamic loading messages to improve user experience as per instructions
    const messages = {
      ocr: "Gemini escanendo documento e extraindo escrita...",
      narrator: "Gemini analisando objetos, cores e elementos visuais...",
      "email-writer": "Gemini gerando uma estrutura profissional de email para sua foto...",
    };
    setAiMessage(messages[mode]);

    try {
      const res = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: selectedPhoto.base64Data,
          mode,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Erro na resposta do servidor.");
      }

      const generated = data.result;

      if (mode === "email-writer") {
        // Attempt to parse default subject from top of response: "Assunto: ..."
        const subjectMatch = generated.match(/Assunto:\s*(.*)/i);
        if (subjectMatch && subjectMatch[1]) {
          setSubject(subjectMatch[1].trim());
          // Strip "Assunto: ..." line from body for cleanliness
          const cleanBody = generated.replace(/Assunto:\s*(.*)/i, "").trim();
          setBody(cleanBody);
        } else {
          setSubject("Atualização - Foto Anexo");
          setBody(generated);
        }
      } else {
        // Append or set body
        if (body) {
          setBody(`${body}\n\n--- [Transcrição Gemini] ---\n${generated}`);
        } else {
          setBody(generated);
        }
        if (!subject) {
          setSubject(mode === "ocr" ? "Transcrição de Documento Capturado" : "Análise Narrativa de Imagem");
        }
      }

      setSuccessInfo(`Sucesso! IA Gemini gerou o conteúdo baseado na sua foto.`);
    } catch (err: any) {
      console.error(err);
      setErrorText(`Erro de IA: ${err.message || "Não foi possível conectar com o Gemini."}`);
    } finally {
      setIsAnalyzing(false);
      setAiMessage("");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!to || !subject || !body) {
      setErrorText("Preencha todos os campos obrigatórios primeiro.");
      return;
    }

    setIsShutterActive(true);
    setErrorText(null);
    setSuccessInfo(null);
    setSimulatedInfo(null);

    try {
      const res = await fetch("/api/send-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to,
          subject,
          body,
          image: selectedPhoto ? selectedPhoto.base64Data : null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Erro ao tentar enviar o e-mail.");
      }

      saveRecipient(to);

      // Trigger standard history callback
      const item: EmailHistoryItem = {
        id: Math.random().toString(36).substring(2, 9),
        to,
        subject,
        timestamp: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }),
        success: true,
      };
      onSendSuccess(item);

      if (data.simulated) {
        setSimulatedInfo(data.message);
      } else {
        setSuccessInfo(data.message || "Obteve êxito absoluto! O e-mail foi remetido com sucesso!");
        // Clear fields on genuine success to avoid duplicate clicks
        setSubject("");
        setBody("");
      }
    } catch (err: any) {
      console.error(err);
      setErrorText(`Falha ao Enviar: ${err.message || "Erro de rede ao conectar com o serviço de envio."}`);
    } finally {
      setIsShutterActive(false);
    }
  };

  return (
    <div id="email-composition-pnl" className="bg-white border border-slate-200 rounded-lg p-6 shadow-sm space-y-6">
      <div>
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-900 flex items-center gap-2">
          <Mail className="text-indigo-600 w-4 h-4" />
          Compor Mensagem
        </h3>
        <p className="text-xs text-slate-500">Preencha os dados e escolha se quer otimizar o corpo com Inteligência Artificial</p>
      </div>

      {/* Selected camera attachment review alert */}
      {selectedPhoto ? (
        <div className="bg-slate-50 border border-slate-200 p-3 rounded flex items-center gap-3">
          <div className="w-12 h-12 rounded overflow-hidden shrink-0 border border-slate-250 bg-white">
            <img src={selectedPhoto.base64Data} alt="Anexo" className="w-full h-full object-cover" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs text-slate-900 font-semibold truncate">Anexo Anexado com Sucesso</p>
            <p className="text-[10px] text-indigo-600 font-mono">ID: {selectedPhoto.id} • Capturado às {selectedPhoto.timestamp}</p>
          </div>
          <span className="text-[9px] bg-white border border-slate-200 text-slate-500 px-2 py-0.5 rounded font-mono">Pronto</span>
        </div>
      ) : (
        <div className="bg-red-50/50 border border-dashed border-red-200 p-4 rounded text-center">
          <p className="text-xs text-red-700 font-bold flex items-center justify-center gap-1.5">
            <AlertTriangle size={14} /> Nenhum anexo selecionado
          </p>
          <p className="text-[10px] text-slate-500 mt-1 max-w-[280px] mx-auto">Você ainda pode enviar um e-mail comum, mas para enviar fotos, primeiro tire ou importe uma imagem no painel ao lado.</p>
        </div>
      )}

      {/* AI Assistance Buttons powered by Gemini */}
      <div className="border border-slate-200 bg-slate-50 p-4 rounded flex flex-col gap-3">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 uppercase tracking-wide">
          <Sparkles className="text-indigo-600 w-4 h-4" />
          <span>Assistente Gemini AI</span>
        </div>

        <p className="text-[11px] text-slate-500 leading-normal">
          Permita que a inteligência do Gemini analise o documento ou imagem selecionada para criar conteúdos instantaneamente.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!selectedPhoto || isAnalyzing}
            onClick={() => handleAiAnalysis("ocr")}
            className="px-3 py-2.5 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-950 border border-slate-200 rounded text-[11px] font-bold shadow-sm transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <FileText size={12} />
            Extrair Texto (OCR)
          </button>

          <button
            type="button"
            disabled={!selectedPhoto || isAnalyzing}
            onClick={() => handleAiAnalysis("narrator")}
            className="px-3 py-2.5 bg-white hover:bg-slate-100 text-slate-700 hover:text-slate-950 border border-slate-200 rounded text-[11px] font-bold shadow-sm transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <ScrollText size={12} />
            Descrever Cena
          </button>

          <button
            type="button"
            disabled={!selectedPhoto || isAnalyzing}
            onClick={() => handleAiAnalysis("email-writer")}
            className="px-3 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded text-[11px] font-bold shadow-sm transition-all inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <Sparkles size={12} />
            Escrever Completo
          </button>
        </div>

        {/* Real-time AI Analysis loading display */}
        <AnimatePresence>
          {isAnalyzing && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-2 p-2.5 bg-indigo-50 border border-indigo-100 rounded text-[11px] text-indigo-700 transition-all font-semibold"
            >
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              <span>{aiMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Main Mail form fields */}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Enviar Para (Destinatário) *</label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 pointer-events-none">
                <User size={14} />
              </span>
              <input
                type="email"
                required
                value={to}
                onChange={(e) => {
                  setTo(e.target.value);
                  setIsSavedFeedback(false);
                }}
                placeholder="exemplo@gmail.com"
                className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 pl-9 pr-3 py-2 rounded text-xs focus:ring-1 focus:ring-indigo-500 focus:bg-white focus:outline-none transition-all font-sans"
              />
            </div>
            {to.trim() && (
              <button
                type="button"
                onClick={handleSaveRecipient}
                className={`px-3 py-2 border rounded text-xs font-bold font-sans transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  isSavedFeedback
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                    : "bg-indigo-50 text-indigo-700 hover:bg-indigo-100 border-indigo-200"
                }`}
                title="Salvar este destinatário para preenchimento automático futuro"
              >
                {isSavedFeedback ? (
                  <>
                    <CheckCircle2 size={13} className="text-emerald-600" />
                    <span>Salvo como padrão!</span>
                  </>
                ) : (
                  <>
                    <RefreshCw size={11} className="animate-pulse" />
                    <span>Salvar Padrão</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Quick autofill memory dropdown history pill tags */}
          {recentRecipients.length > 0 && (
            <div className="flex flex-wrap gap-1 px-1 mt-2 items-center">
              <span className="text-[9px] text-slate-400">Recentes:</span>
              {recentRecipients.map((email, idx) => (
                <button
                  type="button"
                  key={idx}
                  onClick={() => setTo(email)}
                  className="px-2 py-0.5 bg-white hover:bg-slate-50 border border-slate-200 text-slate-650 hover:text-slate-900 rounded text-[9px] tracking-wide transition-all"
                >
                  {email}
                </button>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Assunto da Mensagem *</label>
          <input
            type="text"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Ex: Nota Fiscal de Almoço de Negócios"
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 px-3 py-2 rounded text-xs focus:ring-1 focus:ring-indigo-500 focus:bg-white focus:outline-none transition-all font-sans"
          />
        </div>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Corpo do E-mail *</label>
          <textarea
            required
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={5}
            placeholder="Descreva o conteúdo do anexo ou use o botão do Assistente Gemini AI acima para escanear a imagem e estruturar uma mensagem para você..."
            className="w-full bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 px-3 py-2 rounded text-xs focus:ring-1 focus:ring-indigo-500 focus:bg-white focus:outline-none transition-all font-sans leading-relaxed resize-none font-medium"
          />
        </div>

        {/* Feedback Messages */}
        <AnimatePresence mode="wait">
          {errorText && (
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="bg-red-50 border border-red-150 text-red-700 rounded p-3 text-[11px] leading-relaxed flex items-start gap-2.5"
            >
              <AlertTriangle className="text-red-650 mt-0.5 shrink-0" size={16} />
              <span>{errorText}</span>
            </motion.div>
          )}

          {successInfo && (
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="bg-emerald-50 border border-emerald-150 text-emerald-700 rounded p-3 text-[11px] leading-normal flex items-start gap-2.5"
            >
              <CheckCircle2 className="text-emerald-650 mt-0.5 shrink-0" size={16} />
              <span>{successInfo}</span>
            </motion.div>
          )}

          {simulatedInfo && (
            <motion.div
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="bg-amber-50 border border-amber-100 text-amber-800 rounded p-4 text-[11px] leading-relaxed space-y-1.5"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="text-amber-600 mt-0.5 shrink-0" size={16} />
                <span className="font-bold text-slate-900">E-mail Composto com Sucesso!</span>
              </div>
              <p>{simulatedInfo}</p>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Submit trigger button */}
        <button
          type="submit"
          disabled={isSending}
          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded text-xs transition-all flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {isSending ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-white" />
              <span>Processando e enviando e-mail...</span>
            </>
          ) : (
            <>
              <Send size={13} />
              <span>Remeter E-mail com Foto Anexa</span>
            </>
          )}
        </button>
      </form>
    </div>
  );
}
