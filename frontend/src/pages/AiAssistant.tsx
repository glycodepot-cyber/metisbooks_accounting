import { useState, useRef, useEffect } from "react";
import { sendAiChat, sendAiTriage, draftAiMessage } from "../lib/api";
import { LOCATION_ID } from "../lib/config";
import { Toast } from "../components/Toast";
import type { AiMessage, AiTriageResult, AiDraftResult } from "../types";

export function AiAssistant() {
  const [activeTab, setActiveTab] = useState<"copilot" | "patient_preview" | "triage" | "drafter">("copilot");
  const [messages, setMessages] = useState<AiMessage[]>([
    {
      id: "initial-assistant",
      sender: "assistant",
      text: `👋 **Welcome to Metis AI Dental CRM Copilot!**\n\nI am your intelligent practice assistant directly connected to **CRM (Location: \`${LOCATION_ID}\`)**.\n\nHere are some things you can ask me to do right now:\n\n• **Create CRM Leads:** *"Add contact Sophia Loren sophia@example.com +1 555-0199"*\n• **Appointment Inquiries:** *"Check available hygiene appointment slots"*\n• **Clinical Knowledge:** *"What are our costs and chair time for teeth whitening?"*\n• **Emergency Triage:** *"Patient reports severe lower jaw swelling and pain"*\n• **Communications:** *"Draft a 6-month hygiene recall SMS"*`,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      suggestedReplies: [
        "➕ Add contact Dr. Marcus Vance 555-9012",
        "📅 Next available appointment slots",
        "🦷 Teeth whitening and cleaning fees",
        "📊 Summarize CRM lead activity",
      ],
    },
  ]);

  const [input, setInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" } | null>(null);

  // Triage state
  const [triageSymptoms, setTriageSymptoms] = useState("Throbbing pain on bottom left tooth, sharp sensitivity to cold");
  const [painScale, setPainScale] = useState(6);
  const [durationDays, setDurationDays] = useState(2);
  const [swelling, setSwelling] = useState(false);
  const [fever, setFever] = useState(false);
  const [bleeding, setBleeding] = useState(false);
  const [triageResult, setTriageResult] = useState<AiTriageResult | null>(null);
  const [isTriaging, setIsTriaging] = useState(false);

  // Message drafter state
  const [draftRecipient, setDraftRecipient] = useState("Jane Smith");
  const [draftType, setDraftType] = useState<"appointment_reminder" | "post_op" | "overdue_recall" | "invoice_followup" | "welcome">("overdue_recall");
  const [draftChannel, setDraftChannel] = useState<"sms" | "email">("sms");
  const [customNotes, setCustomNotes] = useState("");
  const [draftResult, setDraftResult] = useState<AiDraftResult | null>(null);
  const [isDrafting, setIsDrafting] = useState(false);

  // Patient preview bot state
  const [patientMessages, setPatientMessages] = useState<AiMessage[]>([
    {
      id: "p1",
      sender: "assistant",
      text: "Hello! Welcome to Metis Dental Care. How can we help your smile today? You can book an appointment, ask about our treatments, or check insurance.",
      timestamp: "Just now",
      suggestedReplies: [
        "Book a new patient exam",
        "Do you offer teeth whitening?",
        "I have a dental emergency",
        "Where is your clinic located?",
      ],
    },
  ]);
  const [patientInput, setPatientInput] = useState("");
  const [isPatientTyping, setIsPatientTyping] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  async function handleSend(textToSend?: string) {
    const text = (textToSend || input).trim();
    if (!text || isTyping) return;

    const userMsg: AiMessage = {
      id: `u_${Date.now()}`,
      sender: "user",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setIsTyping(true);

    try {
      const res = await sendAiChat({
        message: text,
        mode: "copilot",
      });

      const botMsg: AiMessage = {
        id: `b_${Date.now()}`,
        sender: "assistant",
        text: res.reply,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        intent: res.intent,
        actionResult: res.actionResult,
        suggestedReplies: res.suggestedReplies,
      };

      setMessages((prev) => [...prev, botMsg]);
      if (res.actionResult?.success) {
        setToast({ message: res.actionResult.message, type: "success" });
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `b_${Date.now()}`,
          sender: "assistant",
          text: "⚠️ An error occurred connecting to the AI layer. Please ensure your backend is running.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  }

  async function handlePatientSend(textToSend?: string) {
    const text = (textToSend || patientInput).trim();
    if (!text || isPatientTyping) return;

    const userMsg: AiMessage = {
      id: `pu_${Date.now()}`,
      sender: "user",
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setPatientMessages((prev) => [...prev, userMsg]);
    setPatientInput("");
    setIsPatientTyping(true);

    try {
      const res = await sendAiChat({
        message: text,
        mode: "patient",
      });

      setPatientMessages((prev) => [
        ...prev,
        {
          id: `pb_${Date.now()}`,
          sender: "assistant",
          text: res.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          suggestedReplies: res.suggestedReplies,
        },
      ]);
    } finally {
      setIsPatientTyping(false);
    }
  }

  async function handleRunTriage() {
    setIsTriaging(true);
    try {
      const result = await sendAiTriage({
        symptoms: triageSymptoms,
        painScale,
        durationDays,
        swelling,
        fever,
        bleeding,
      });
      setTriageResult(result);
      setToast({ message: "Triage assessment generated successfully", type: "success" });
    } catch {
      setToast({ message: "Failed to run triage assessment", type: "error" });
    } finally {
      setIsTriaging(false);
    }
  }

  async function handleGenerateDraft() {
    setIsDrafting(true);
    try {
      const result = await draftAiMessage({
        contactName: draftRecipient,
        type: draftType,
        channel: draftChannel,
        customNotes: customNotes.trim() || undefined,
      });
      setDraftResult(result);
      setToast({ message: "Communication drafted successfully", type: "success" });
    } catch {
      setToast({ message: "Failed to draft message", type: "error" });
    } finally {
      setIsDrafting(false);
    }
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    setToast({ message: "Copied to clipboard!", type: "success" });
  }

  return (
    <div className="space-y-6">
      {toast && <Toast message={toast.message} type={toast.type} onClose={() => setToast(null)} />}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-indigo-900 via-indigo-800 to-violet-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 -mt-10 -mr-10 w-80 h-80 rounded-full bg-violet-500/20 blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-10 w-60 h-60 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-medium text-indigo-200 mb-3">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Metis AI Engine v2.4 • Active CRM Sync
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-3">
              DentalFlow AI CRM Layer
            </h1>
            <p className="mt-2 text-indigo-200 text-sm max-w-2xl leading-relaxed">
              Autonomous clinical conversational intelligence and CRM copilot. Creates HighLevel contacts, schedules visits, performs clinical triage, and automates patient recall.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 bg-white/10 backdrop-blur-md p-3 rounded-2xl border border-white/15">
            <div className="text-right px-2">
              <p className="text-xs text-indigo-200">GHL Location</p>
              <p className="text-xs font-mono font-semibold text-white truncate max-w-[120px]">
                {LOCATION_ID}
              </p>
            </div>
            <div className="h-8 w-px bg-white/20" />
            <div className="text-right px-2">
              <p className="text-xs text-indigo-200">AI Status</p>
              <p className="text-xs font-semibold text-emerald-300">Operational</p>
            </div>
          </div>
        </div>

        {/* Tab Switcher */}
        <div className="mt-6 flex flex-wrap gap-2 pt-4 border-t border-white/10">
          <button
            type="button"
            onClick={() => setActiveTab("copilot")}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === "copilot"
                ? "bg-white text-indigo-900 shadow-md"
                : "bg-white/10 text-white hover:bg-white/15 border border-white/10"
              }`}
          >
            🤖 Staff CRM Copilot
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("patient_preview")}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === "patient_preview"
                ? "bg-white text-indigo-900 shadow-md"
                : "bg-white/10 text-white hover:bg-white/15 border border-white/10"
              }`}
          >
            🌐 Patient Web Chatbot
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("triage")}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === "triage"
                ? "bg-white text-indigo-900 shadow-md"
                : "bg-white/10 text-white hover:bg-white/15 border border-white/10"
              }`}
          >
            🩺 Clinical Triage Checker
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("drafter")}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === "drafter"
                ? "bg-white text-indigo-900 shadow-md"
                : "bg-white/10 text-white hover:bg-white/15 border border-white/10"
              }`}
          >
            ✉️ AI Message Drafter
          </button>
        </div>
      </div>

      {/* TAB 1: PRACTICE COPILOT */}
      {activeTab === "copilot" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Chat Interface (2 cols) */}
          <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 shadow-sm flex flex-col h-[650px] overflow-hidden">
            {/* Quick Action Suggestion Bar */}
            <div className="p-3.5 bg-slate-50 border-b border-slate-200/80 flex items-center gap-2 overflow-x-auto text-xs">
              <span className="font-semibold text-slate-500 uppercase tracking-wider text-[11px] shrink-0">
                Suggestions:
              </span>
              <button
                type="button"
                onClick={() => handleSend("Add contact Sophia Loren sophia@cinema.com 555-0199")}
                className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 transition"
              >
                ➕ Add Contact Sophia
              </button>
              <button
                type="button"
                onClick={() => handleSend("Check available hygiene appointment slots")}
                className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 transition"
              >
                📅 Available Slots
              </button>
              <button
                type="button"
                onClick={() => handleSend("What are the pricing estimates for teeth whitening and root canal?")}
                className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 transition"
              >
                🦷 Procedure Fees
              </button>
              <button
                type="button"
                onClick={() => handleSend("Patient has emergency toothache with swelling")}
                className="shrink-0 px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 transition"
              >
                🚨 Emergency Triage
              </button>
            </div>

            {/* Chat Messages */}
            <div className="flex-1 p-6 overflow-y-auto space-y-5 bg-slate-50/50">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-xs font-medium text-slate-500">
                      {msg.sender === "user" ? "You" : "Metis Dental Copilot"}
                    </span>
                    <span className="text-[11px] text-slate-400">{msg.timestamp}</span>
                  </div>

                  <div
                    className={`max-w-[85%] rounded-2xl px-5 py-3.5 shadow-xs ${msg.sender === "user"
                        ? "bg-indigo-600 text-white"
                        : "bg-white text-slate-800 border border-slate-200"
                      }`}
                  >
                    <div className="text-sm leading-relaxed whitespace-pre-wrap">{msg.text}</div>

                    {/* Action Execution Banner */}
                    {msg.actionResult && (
                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-md font-medium ${msg.actionResult.success
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-rose-50 text-rose-700 border border-rose-200"
                              }`}
                          >
                            {msg.actionResult.success ? "✓ GHL CRM Action Executed" : "✕ Failed"}
                          </span>
                          <span className="text-slate-600 font-medium">{msg.actionResult.message}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Suggested Prompt Chips */}
                  {msg.suggestedReplies && msg.suggestedReplies.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2.5 max-w-[90%]">
                      {msg.suggestedReplies.map((reply, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => handleSend(reply)}
                          className="text-xs bg-white hover:bg-indigo-50 hover:text-indigo-700 hover:border-indigo-300 border border-slate-200 text-slate-700 px-3 py-1.5 rounded-full transition-all duration-150 shadow-2xs active:scale-95 flex items-center gap-1.5"
                        >
                          <span>{reply}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}

              {isTyping && (
                <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-2xl px-5 py-3.5 w-24 shadow-xs">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-bounce" />
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.2s]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.4s]" />
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Input Bar */}
            <div className="p-4 bg-white border-t border-slate-200 flex items-center gap-3">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                  }
                }}
                placeholder="Ask anything or type 'Add contact Alex Rivera 555-0144'..."
                className="flex-1 text-sm bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
              />
              <button
                type="button"
                onClick={() => handleSend()}
                disabled={!input.trim() || isTyping}
                className="px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-medium text-sm shadow-sm transition flex items-center gap-2"
              >
                <span>Send</span>
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </button>
            </div>
          </div>

          {/* Right Sidebar: Live CRM Context & Capabilities */}
          <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
              <h3 className="font-semibold text-slate-900 text-base mb-4 flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                CRM Context & Tools
              </h3>

              <div className="space-y-3.5 text-sm">
                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Active GHL Location</p>
                  <p className="text-sm font-mono font-medium text-slate-800 mt-0.5">{LOCATION_ID}</p>
                </div>

                <div className="p-3 rounded-2xl bg-slate-50 border border-slate-100">
                  <p className="text-xs text-slate-400 uppercase tracking-wider font-semibold">Supported AI Actions</p>
                  <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                    <li className="flex items-center gap-1.5">
                      <span className="text-emerald-500">✓</span> Automatic HighLevel Contact Creation
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span className="text-emerald-500">✓</span> Clinical Dental Emergency Triage
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span className="text-emerald-500">✓</span> Procedure Costs & Chair Time FAQ
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span className="text-emerald-500">✓</span> SMS/Email Follow-Up Drafter
                    </li>
                    <li className="flex items-center gap-1.5">
                      <span className="text-emerald-500">✓</span> HighLevel Calendar Availability
                    </li>
                  </ul>
                </div>

                <div className="p-3.5 rounded-2xl bg-indigo-50/70 border border-indigo-100 text-xs text-indigo-900">
                  <p className="font-semibold flex items-center gap-1">
                    💡 Pro Tip
                  </p>
                  <p className="mt-1 text-indigo-700 leading-relaxed">
                    You can type natural language commands like <em>&quot;Add contact John Doe john@email.com 555-1234&quot;</em> and Metis AI will create the patient contact in Votelwithout leaving this screen.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm">
              <h3 className="font-semibold text-slate-900 text-base mb-3">Popular Dental Queries</h3>
              <div className="space-y-2">
                {[
                  "What does a tooth-colored filling cost?",
                  "How long does in-office teeth whitening take?",
                  "Draft a post-treatment care message for extraction",
                  "What are symptoms of a dental emergency?",
                ].map((q, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="w-full text-left p-2.5 rounded-xl text-xs text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 border border-slate-100 transition"
                  >
                    💬 {q}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PATIENT WEB CHATBOT PREVIEW */}
      {activeTab === "patient_preview" && (
        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-sm">
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-6">
              <span className="px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-semibold uppercase tracking-wider border border-indigo-100">
                Patient Self-Service Mode
              </span>
              <h2 className="text-xl font-bold text-slate-900 mt-2">Practice Website Widget Live Preview</h2>
              <p className="text-sm text-slate-500 mt-1">
                This is how prospective patients and existing visitors experience your 24/7 AI chatbot on your clinic website.
              </p>
            </div>

            {/* Mock Phone / Widget Container */}
            <div className="border border-slate-200 rounded-3xl overflow-hidden shadow-xl bg-slate-50 flex flex-col h-[520px]">
              {/* Widget Header */}
              <div className="bg-indigo-600 text-white p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center font-bold text-base">
                    🦷
                  </div>
                  <div>
                    <h4 className="font-semibold text-sm">Metis Dental Care Assistant</h4>
                    <p className="text-xs text-indigo-200 flex items-center gap-1">
                      <span className="w-2 h-2 rounded-full bg-emerald-400" /> Typically replies instantly
                    </p>
                  </div>
                </div>
              </div>

              {/* Chat Body */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3.5 text-sm">
                {patientMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-[13px] leading-relaxed shadow-xs ${msg.sender === "user"
                          ? "bg-indigo-600 text-white"
                          : "bg-white text-slate-800 border border-slate-200"
                        }`}
                    >
                      {msg.text}
                    </div>

                    {msg.suggestedReplies && (
                      <div className="flex flex-wrap gap-1.5 mt-2 max-w-[90%]">
                        {msg.suggestedReplies.map((r, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => handlePatientSend(r)}
                            className="text-xs bg-white hover:bg-indigo-50 hover:text-indigo-700 border border-slate-200 text-slate-600 px-2.5 py-1 rounded-full transition"
                          >
                            {r}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {isPatientTyping && (
                  <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-2xl px-4 py-2 w-16">
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.2s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.4s]" />
                  </div>
                )}
              </div>

              {/* Input */}
              <div className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
                <input
                  type="text"
                  value={patientInput}
                  onChange={(e) => setPatientInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handlePatientSend();
                  }}
                  placeholder="Ask a question or book an exam..."
                  className="flex-1 text-sm bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => handlePatientSend()}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: CLINICAL TRIAGE CHECKER */}
      {activeTab === "triage" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Triage Questionnaire */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-sm">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center font-bold text-lg border border-rose-100">
                🚨
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 text-base">Dental Symptom & Emergency Triage</h3>
                <p className="text-xs text-slate-500">Clinical decision protocol for incoming patient symptoms</p>
              </div>
            </div>

            <div className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Patient Reported Symptoms
                </label>
                <textarea
                  rows={3}
                  value={triageSymptoms}
                  onChange={(e) => setTriageSymptoms(e.target.value)}
                  placeholder="e.g. Throbbing pain, broken crown, sensitive to hot/cold..."
                  className="w-full text-sm p-3.5 rounded-2xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
                    Pain Scale (1 - 10)
                  </label>
                  <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${painScale >= 8 ? "bg-rose-100 text-rose-700" : painScale >= 5 ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"
                    }`}>
                    {painScale} / 10 ({painScale >= 8 ? "Severe" : painScale >= 5 ? "Moderate" : "Mild"})
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  value={painScale}
                  onChange={(e) => setPainScale(Number(e.target.value))}
                  className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-indigo-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Duration (Days)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={durationDays}
                    onChange={(e) => setDurationDays(Number(e.target.value))}
                    className="w-full text-sm p-3 rounded-xl bg-slate-50 border border-slate-200"
                  />
                </div>

                <div className="space-y-2 pt-5">
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={swelling}
                      onChange={(e) => setSwelling(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Visible Facial/Gum Swelling</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={fever}
                      onChange={(e) => setFever(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Fever or Chills</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={bleeding}
                      onChange={(e) => setBleeding(e.target.checked)}
                      className="rounded text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>Active Bleeding</span>
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRunTriage}
                disabled={isTriaging || !triageSymptoms.trim()}
                className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm transition disabled:opacity-50"
              >
                {isTriaging ? "Analyzing Clinical Symptoms..." : "Run AI Triage Assessment"}
              </button>
            </div>
          </div>

          {/* Triage Result Display */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-sm flex flex-col justify-between">
            <div>
              <h3 className="font-semibold text-slate-900 text-base mb-4 flex items-center justify-between">
                <span>Clinical Triage Report</span>
                {triageResult && (
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${triageResult.urgency === "EMERGENCY"
                        ? "bg-rose-100 text-rose-700 border border-rose-200"
                        : triageResult.urgency === "URGENT"
                          ? "bg-amber-100 text-amber-700 border border-amber-200"
                          : "bg-emerald-100 text-emerald-700 border border-emerald-200"
                      }`}
                  >
                    Level: {triageResult.urgency}
                  </span>
                )}
              </h3>

              {triageResult ? (
                <div className="space-y-4 text-sm">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Severity Score</p>
                    <div className="flex items-center gap-3 mt-1.5">
                      <div className="flex-1 bg-slate-200 h-2.5 rounded-full overflow-hidden">
                        <div
                          className={`h-full ${triageResult.severityScore >= 65
                              ? "bg-rose-600"
                              : triageResult.severityScore >= 35
                                ? "bg-amber-500"
                                : "bg-emerald-500"
                            }`}
                          style={{ width: `${triageResult.severityScore}%` }}
                        />
                      </div>
                      <span className="font-bold text-sm text-slate-700">{triageResult.severityScore}/100</span>
                    </div>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Clinical Summary</p>
                    <p className="mt-1 text-slate-700 text-xs leading-relaxed">{triageResult.clinicalSummary}</p>
                  </div>

                  <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-100">
                    <p className="text-xs font-semibold text-indigo-900 uppercase tracking-wider">Recommended Action Plan</p>
                    <p className="mt-1 text-indigo-950 text-xs leading-relaxed font-medium">
                      {triageResult.recommendedAction}
                    </p>
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100">
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Suggested GHL Booking Type</p>
                    <p className="mt-1 text-slate-900 font-semibold text-sm">
                      {triageResult.suggestedAppointmentType}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-slate-400">
                  <span className="text-3xl mb-2">📋</span>
                  <p className="text-sm">Enter patient symptoms and click &quot;Run AI Triage Assessment&quot; to generate recommendations.</p>
                </div>
              )}
            </div>

            {triageResult && (
              <p className="text-[11px] text-slate-400 italic mt-4 pt-3 border-t border-slate-100">
                {triageResult.warningNotice}
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: SMART MESSAGE DRAFTER */}
      {activeTab === "drafter" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Drafter Config */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-sm">
            <h3 className="font-semibold text-slate-900 text-base mb-5 flex items-center gap-2">
              <span>✉️</span> Patient Communication Generator
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Patient Full Name
                </label>
                <input
                  type="text"
                  value={draftRecipient}
                  onChange={(e) => setDraftRecipient(e.target.value)}
                  placeholder="e.g. Jane Smith"
                  className="w-full text-sm p-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Template Purpose
                </label>
                <select
                  value={draftType}
                  onChange={(e) => setDraftType(e.target.value as any)}
                  className="w-full text-sm p-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                >
                  <option value="overdue_recall">6-Month Hygiene / Cleaning Recall</option>
                  <option value="appointment_reminder">Upcoming Visit Appointment Reminder</option>
                  <option value="post_op">Post-Op Care & Recovery Instructions</option>
                  <option value="invoice_followup">Outstanding Statement / Invoice Follow-up</option>
                  <option value="welcome">Welcome New Patient to Practice</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Delivery Channel
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-700 font-medium">
                    <input
                      type="radio"
                      name="channel"
                      value="sms"
                      checked={draftChannel === "sms"}
                      onChange={() => setDraftChannel("sms")}
                    />
                    <span>HighLevel SMS (Direct Text)</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-700 font-medium">
                    <input
                      type="radio"
                      name="channel"
                      value="email"
                      checked={draftChannel === "email"}
                      onChange={() => setDraftChannel("email")}
                    />
                    <span>Formal Email</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Custom Notes / Clinical Context (Optional)
                </label>
                <input
                  type="text"
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="e.g. Mention 10% cash discount, or tooth #19 sensitivity"
                  className="w-full text-sm p-3 rounded-xl bg-slate-50 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
              </div>

              <button
                type="button"
                onClick={handleGenerateDraft}
                disabled={isDrafting || !draftRecipient.trim()}
                className="w-full py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-sm transition disabled:opacity-50 mt-2"
              >
                {isDrafting ? "Drafting with AI..." : "Generate Patient Message"}
              </button>
            </div>
          </div>

          {/* Generated Message Display */}
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-slate-900 text-base">Generated Copy</h3>
                {draftResult && (
                  <button
                    type="button"
                    onClick={() => copyToClipboard(draftResult.message)}
                    className="px-3 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-medium transition flex items-center gap-1.5"
                  >
                    <span>Copy Text</span>
                  </button>
                )}
              </div>

              {draftResult ? (
                <div className="space-y-4">
                  {draftResult.subject && (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                      <span className="font-semibold text-slate-500">Subject: </span>
                      <span className="text-slate-800 font-medium">{draftResult.subject}</span>
                    </div>
                  )}

                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 text-sm whitespace-pre-wrap text-slate-800 leading-relaxed font-sans">
                    {draftResult.message}
                  </div>
                </div>
              ) : (
                <div className="h-64 flex flex-col items-center justify-center text-center p-6 text-slate-400">
                  <span className="text-3xl mb-2">✍️</span>
                  <p className="text-sm">Click &quot;Generate Patient Message&quot; to create personalized copy.</p>
                </div>
              )}
            </div>

            <div className="pt-4 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
              <span>Channel: {draftChannel.toUpperCase()}</span>
              <span>Ready for HighLevel Campaigns</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
