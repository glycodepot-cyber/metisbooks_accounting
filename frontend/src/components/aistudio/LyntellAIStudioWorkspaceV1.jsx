import React, { useState, useEffect, useRef, useContext } from "react";
import { useNavigate } from "react-router-dom";
import {
  Sparkles,
  Plus,
  Send,
  Square,
  PanelLeftClose,
  PanelLeftOpen,
  LayoutDashboard,
  BarChart3,
  Table2,
  FileSpreadsheet,
  FileText,
  Code2,
  History,
  Globe,
  Download,
  CloudUpload,
  Trash2,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Loader2,
  Paperclip,
  X,
  Maximize2,
  Minimize2,
  Calculator,
  FolderOpen,
  Activity,
  MessageSquare,
  Sliders,
  Eye,
  RotateCcw,
  Wrench,
  ExternalLink,
  Settings,
  Mic,
  MicOff, Volume2,
  ChevronDown,
  Network
} from "lucide-react";
import {
  streamStudioTurn,
  fetchStudioConversations,
  fetchStudioConversationDetail,
  deleteStudioConversation,
  fetchStudioArtifacts,
  fetchStudioArtifactById,
  updateStudioArtifact,
  restoreStudioArtifactVersion,
  publishStudioArtifact,
  exportStudioArtifactCloud,
  deleteStudioArtifact,
  confirmStudioWriteAction,
  rejectStudioWriteAction,
  fetchStudioUsage,
  transcribeVoiceAudio,
} from "../../services/aiStudioApi";
import DynamicArtifactRenderer from "./registry/DynamicArtifactRenderer";
import ArtifactEditorPanel from "./ArtifactEditorPanel";
import FormattedAIResponse from "./widgets/FormattedAIResponse";
import {
  exportArtifactToPdf,
  generateArtifactPdfBlobUrl,
  exportArtifactToExcel,
  exportArtifactToJson,
  exportArtifactToJsx,
} from "./utils/studioExporters";
import LyraSettingsPanel from "./LyraSettingsPanel";
// DentalFlow integration fallback stubs for legacy standalone imports
const ProjectContext = React.createContext({ selectedProject: null, setSelectedProject: () => { } });
const useFullProjects = () => ({ data: [] });
const useOrganization = () => ({ data: null });
const showNotification = (msg, type = "info") => {
  if (type === "error") console.error(msg);
  else console.log(msg);
};
const AIStudioLegacyTools = () => null;


const MODULE_PILLS = [
  { id: "all", label: "All Software Suite" },
  { id: "invoices", label: "Invoices & Billing" },
  { id: "contacts", label: "Clients & CRM" },
  { id: "quotations", label: "Proposals & SOWs" },
  { id: "purchase_orders", label: "Procurement & POs" },
  { id: "events", label: "Sync & Integrations" },
];


const formatToolChipName = (toolName = "") => {
  if (toolName === "inspect_erp_module_schema") return "AI Query Engine • Schema Inspect";
  if (toolName === "run_erp_query_engine") return "AI Query Engine • Safe DB Query";
  return toolName;
};

const OUTPUT_TYPES = [
  { id: "auto", label: "Auto-Detect", icon: Sparkles },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "report", label: "Report", icon: FileText },
  { id: "table", label: "Table", icon: Table2 },
  { id: "chart", label: "Chart", icon: BarChart3 },
  { id: "custom_app", label: "React App", icon: Code2 },
];

const ANALYTICS_QUICK_QUESTIONS = [
  {
    module: "invoices",
    label: "Overdue Client Invoices",
    prompt:
      "Which client accounts currently have unpaid or overdue invoices, and what is the total pending receivable balance?",
  },
  {
    module: "contacts",
    label: "Contract Renewals & Retention",
    prompt:
      "Which client accounts are up for annual software subscription renewals or SLA reviews this quarter, and who needs follow-up?",
  },
  {
    module: "quotations",
    label: "Pending Software Proposals",
    prompt:
      "List all enterprise software proposals and SOW quotations currently awaiting client sign-off, grouped by solution tier and estimated cost.",
  },
  {
    module: "purchase_orders",
    label: "Cloud & Vendor POs",
    prompt:
      "Show all pending software vendor licenses and cloud infrastructure purchase orders with expected fulfillment dates, vendor names, and total amounts.",
  },
  {
    module: "invoices",
    label: "Monthly Billed Revenue (MRR)",
    prompt:
      "What is our enterprise software suite's total billed revenue, collected amount, and collection efficiency rate for this month?",
  },
  {
    module: "contacts",
    label: "CRM Client Lead Conversions",
    prompt:
      "How many new enterprise client leads were captured through our CRM this month and what is the conversion rate to booked contracts?",
  },
];

const STARTER_TEMPLATES = [
  {
    title: "Executive Software Revenue & SaaS Production Dashboard",
    module: "invoices",
    type: "dashboard",
    prompt:
      "Build an Executive Software & SaaS Revenue Dashboard using live MetisSuite data showing monthly billed revenue, collection rates, overdue client balances, and module revenue breakdown.",
  },
  {
    title: "Client Account Retention & Subscription Renewal Report",
    module: "contacts",
    type: "report",
    prompt:
      "Generate a comprehensive Client Account Retention & Subscription Renewal Report detailing upcoming contract renewals, SLA compliance, and account health metrics.",
  },
  {
    title: "Software Proposal & SOW Acceptance Tracker",
    module: "quotations",
    type: "table",
    prompt:
      "Create an interactive Software Proposal & SOW Tracker displaying enterprise software solutions (cloud licenses, microservices, implementation), estimated vs accepted costs, and client approval status.",
  },
  {
    title: "IT Infrastructure & Cloud Procurement Monitor",
    module: "purchase_orders",
    type: "dashboard",
    prompt:
      "Build an IT Infrastructure, Cloud & Procurement PO Dashboard tracking software vendor licenses, cloud fulfillment statuses, delivery schedules, and monthly procurement budgets.",
  },
  {
    title: "CRM Enterprise Lead Pipeline & Sync Monitor",
    module: "events",
    type: "chart",
    prompt:
      "Create a visual trend chart analyzing new enterprise client leads from CRM, weekly lead volume, contract conversions, and webhook sync event health.",
  },
  {
    title: "Software Licensing & Implementation Fee Calculator",
    module: "quotations",
    type: "custom_app",
    prompt:
      "Build an interactive Software Licensing & Implementation Fee Calculator app allowing staff to select software modules, configure seat tiers, calculate enterprise discounts, and schedule payment milestones.",
  },
];

function compactTokens(val) {
  const n = Number(val) || 0;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

const SpeechRecognition =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

const VOICE_MODELS = [
  {
    id: "browser",
    name: "Web Speech API (Realtime)",
    description: "Instant dictation as you speak (built-in browser engine)",
    badge: "Realtime",
  },
  {
    id: "whisper-1",
    name: "OpenAI Whisper-1 (Neural)",
    description: "High-accuracy neural transcription for enterprise software, legal & SaaS technical terminology & accents",
    badge: "OpenAI Whisper",
  },
];

const VOICE_LANGUAGES = [
  { code: "en-US", name: "English (US)" },
  { code: "en-IN", name: "English (India)" },
  { code: "hi-IN", name: "Hindi (हिंदी)" },
  { code: "ml-IN", name: "Malayalam (മലയാളം)" },
  { code: "ta-IN", name: "Tamil (தமிழ்)" },
  { code: "ar-AE", name: "Arabic (العربية)" },
];


const LyntellAiStudioWorkspaceV1 = () => {
  const navigate = useNavigate();
  const { selectedProjectId } = useContext(ProjectContext) || {};
  const { data: fullProjects = [] } = useFullProjects();
  const { data: organization } = useOrganization();

  // Top-level mode: 'studio' | 'classic' | 'settings'
  const [workspaceMode, setWorkspaceMode] = useState("studio");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarTab, setSidebarTab] = useState("threads"); // threads | assets | usage
  const [canvasExpanded, setCanvasExpanded] = useState(false);
  const [canvasTab, setCanvasTab] = useState("preview"); // preview | edit | code | versions

  // Context & composer state
  const [selectedProject, setSelectedProject] = useState(
    selectedProjectId ? String(selectedProjectId) : "",
  );
  const [moduleContext, setModuleContext] = useState("all");
  const [preferredType, setPreferredType] = useState("auto");
  const [promptInput, setPromptInput] = useState("");
  const [attachedImage, setAttachedImage] = useState(null);
  const [attachedImagePreview, setAttachedImagePreview] = useState(null);
  const [attachedFile, setAttachedFile] = useState(null); // { name, size, type, data, text }

  // Conversation & streaming state
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const streamingTextRef = useRef("");
  const [streamingTools, setStreamingTools] = useState([]);
  const [buildingArtifactMeta, setBuildingArtifactMeta] = useState(null);

  // Active Artifact & Library state
  const [activeArtifact, setActiveArtifact] = useState(null);
  const [artifactVersions, setArtifactVersions] = useState([]);
  const [detachArtifactForNextTurn, setDetachArtifactForNextTurn] = useState(false);
  const [libraryScope, setLibraryScope] = useState("all");
  const [libraryArtifacts, setLibraryArtifacts] = useState([]);
  const [usageData, setUsageData] = useState(null);
  const [isSavingArtifact, setIsSavingArtifact] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState(null);
  const [isBuildingPdf, setIsBuildingPdf] = useState(false);

  // Voice-to-text state
  const [voiceModel, setVoiceModel] = useState("browser"); // "browser" | "whisper-1"
  const [voiceLanguage, setVoiceLanguage] = useState("en-US");
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [interimTranscript, setInterimTranscript] = useState("");
  const [showVoiceMenu, setShowVoiceMenu] = useState(false);

  const abortRef = useRef(null);
  const chatEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const speechRecognitionRef = useRef(null);
  const isManuallyStoppingSpeechRef = useRef(false);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const voiceMenuRef = useRef(null);

  const orgName = organization?.name || usageData?.orgBranding?.name || "Metissuite ERP";
  const baseCurrency =
    organization?.baseCurrency || usageData?.orgBranding?.baseCurrency || "INR";
  const rawOrgCompId = String(
    usageData?.orgBranding?.companyId ?? organization?.companyId ?? "",
  ).trim();
  const orgBranding = {
    name: orgName,
    logoUrl: usageData?.orgBranding?.logoUrl || organization?.logo || null,
    logoDataUrl: usageData?.orgBranding?.logoDataUrl || null,
    taxId: usageData?.orgBranding?.taxId || organization?.taxId || "",
    companyId: rawOrgCompId.includes("@") ? "" : rawOrgCompId,
    email:
      usageData?.orgBranding?.email || (rawOrgCompId.includes("@") ? rawOrgCompId : ""),
    address: usageData?.orgBranding?.address || organization?.address || "",
    location: usageData?.orgBranding?.location || organization?.location || "",
    state: usageData?.orgBranding?.state || organization?.state || "",
    country: usageData?.orgBranding?.country || organization?.country || "",
    mobile:
      usageData?.orgBranding?.mobile ||
      (organization?.mobile ? String(organization.mobile) : ""),
    prefix: usageData?.orgBranding?.prefix || organization?.prefix || "LYN",
    baseCurrency,
  };

  useEffect(() => {
    let revokedUrl = null;
    let cancelled = false;

    if (canvasTab !== "pdf" || !activeArtifact) {
      setPdfPreviewUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return null;
      });
      return undefined;
    }

    setIsBuildingPdf(true);
    generateArtifactPdfBlobUrl(activeArtifact, orgBranding)
      .then((url) => {
        if (cancelled) {
          if (url) URL.revokeObjectURL(url);
          return;
        }
        revokedUrl = url;
        setPdfPreviewUrl((prev) => {
          if (prev) URL.revokeObjectURL(prev);
          return url;
        });
      })
      .catch(() => {
        if (!cancelled) showNotification("Could not render PDF preview", "error");
      })
      .finally(() => {
        if (!cancelled) setIsBuildingPdf(false);
      });

    return () => {
      cancelled = true;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [
    canvasTab,
    activeArtifact?.id,
    activeArtifact?.currentVersion,
    usageData?.orgBranding?.logoDataUrl,
    orgName,
  ]);

  useEffect(() => {
    if (selectedProjectId && !selectedProject) {
      setSelectedProject(String(selectedProjectId));
    }
  }, [selectedProjectId]);

  // Close voice settings dropdown when clicked outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (voiceMenuRef.current && !voiceMenuRef.current.contains(e.target)) {
        setShowVoiceMenu(false);
      }
    };
    if (showVoiceMenu) {
      document.addEventListener("mousedown", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, [showVoiceMenu]);

  // Clean up any active voice recording or recognition on unmount
  useEffect(() => {
    return () => {
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
      if (speechRecognitionRef.current) {
        try {
          speechRecognitionRef.current.abort();
        } catch (_e) { }
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch (_e) { }
      }
    };
  }, []);

  const loadInitialLists = async () => {
    try {
      const [convs, arts, usage] = await Promise.all([
        fetchStudioConversations().catch(() => []),
        fetchStudioArtifacts({ scope: libraryScope }).catch(() => []),
        fetchStudioUsage().catch(() => null),
      ]);
      setConversations(convs);
      setLibraryArtifacts(arts);
      if (usage) setUsageData(usage);
    } catch (_err) {
      // Non-blocking initial load
    }
  };

  useEffect(() => {
    loadInitialLists();
  }, [libraryScope]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText, streamStatus]);

  const handleSelectConversation = async (convId) => {
    try {
      const detail = await fetchStudioConversationDetail(convId);
      if (!detail) return;
      // The API returns the conversation record directly (not nested under
      // `conversation`). Normalize it here so clicking a chat opens reliably.
      const conversation = detail.conversation || detail;
      const artifacts = detail.artifacts || conversation.artifacts || [];
      const activeArtifact = detail.activeArtifact || artifacts.find(
        (artifact) => artifact.id === conversation.activeArtifactId,
      ) || artifacts[artifacts.length - 1] || null;
      setActiveConversationId(conversation.id);
      setMessages(detail.messages || []);
      setActiveArtifact(activeArtifact);
      setArtifactVersions(detail.versions || activeArtifact?.versions || []);
      setDetachArtifactForNextTurn(false);
      setCanvasTab("preview");
      if (conversation.projectId) {
        setSelectedProject(String(conversation.projectId));
      }
      if (conversation.moduleContext) {
        setModuleContext(conversation.moduleContext);
      }
    } catch (err) {
      showNotification(err.message || "Failed to load conversation", "error");
    }
  };

  const handleNewSession = () => {
    if (isStreaming) {
      abortRef.current?.abort();
      setIsStreaming(false);
    }
    setActiveConversationId(null);
    setMessages([]);
    setActiveArtifact(null);
    setArtifactVersions([]);
    setDetachArtifactForNextTurn(false);
    setStreamingText("");
    setStreamStatus("");
    setBuildingArtifactMeta(null);
    setCanvasTab("preview");
  };

  // ─── Voice-to-Text Handlers ───────────────────────────────────────────────
  const startRecordingTimer = () => {
    setRecordingSeconds(0);
    if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    recordingTimerRef.current = setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
  };

  const stopRecordingTimer = () => {
    if (recordingTimerRef.current) {
      clearInterval(recordingTimerRef.current);
      recordingTimerRef.current = null;
    }
  };

  const formatVoiceDuration = (sec) => {
    const mins = Math.floor(sec / 60);
    const remainder = sec % 60;
    return `${mins}:${remainder < 10 ? "0" : ""}${remainder}`;
  };

  const handleStartBrowserVoice = () => {
    if (!SpeechRecognition) {
      showNotification("Web Speech API is not supported in this browser. Switching to OpenAI Whisper.", "info");
      setVoiceModel("whisper-1");
      handleStartWhisperVoice();
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = voiceLanguage;

      recognition.onstart = () => {
        isManuallyStoppingSpeechRef.current = false;
        setIsRecording(true);
        startRecordingTimer();
      };

      recognition.onresult = (event) => {
        let interim = "";
        let finalChunk = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcriptPart = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalChunk += transcriptPart;
          } else {
            interim += transcriptPart;
          }
        }

        if (finalChunk) {
          setPromptInput((prev) => (prev ? `${prev.trim()} ${finalChunk.trim()}` : finalChunk.trim()));
          setInterimTranscript("");
        } else {
          setInterimTranscript(interim);
        }
      };

      recognition.onerror = (event) => {
        // "aborted" and "no-speech" are normal lifecycle events when user stops or pauses
        if (event.error === "aborted" || event.error === "no-speech") {
          return;
        }

        console.error("Speech recognition error:", event.error);
        if (event.error === "not-allowed") {
          showNotification("Microphone access denied. Please grant microphone permission.", "error");
        } else if (event.error === "network") {
          showNotification("Browser speech recognition network error. Switching to OpenAI Whisper.", "warning");
          setVoiceModel("whisper-1");
        } else {
          showNotification(`Speech recognition issue: ${event.error}`, "warning");
        }
        stopVoiceRecording();
      };

      recognition.onend = () => {
        setIsRecording(false);
        stopRecordingTimer();
        setInterimTranscript("");
      };

      speechRecognitionRef.current = recognition;
      recognition.start();
    } catch (err) {
      console.error("Failed to start speech recognition:", err);
      showNotification("Could not start speech recognition.", "error");
      setIsRecording(false);
      stopRecordingTimer();
    }
  };

  const handleStartWhisperVoice = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showNotification("Audio recording is not supported in this browser environment.", "error");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];

      let mimeType = "audio/webm";
      if (!MediaRecorder.isTypeSupported("audio/webm")) {
        if (MediaRecorder.isTypeSupported("audio/mp4")) {
          mimeType = "audio/mp4";
        } else if (MediaRecorder.isTypeSupported("audio/ogg")) {
          mimeType = "audio/ogg";
        } else {
          mimeType = "";
        }
      }

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          audioChunksRef.current.push(e.data);
        }
      };

      recorder.onstop = async () => {
        // Stop audio tracks so microphone indicator turns off
        stream.getTracks().forEach((track) => track.stop());

        const chunks = audioChunksRef.current;
        if (!chunks || chunks.length === 0) {
          setIsTranscribing(false);
          return;
        }

        const actualMime = chunks[0]?.type || mimeType || "audio/webm";
        const audioBlob = new Blob(chunks, { type: actualMime });

        if (audioBlob.size < 500) {
          showNotification("Audio recording was too short or empty.", "warning");
          setIsTranscribing(false);
          return;
        }

        setIsTranscribing(true);
        try {
          const langCode = voiceLanguage.split("-")[0] || "en";
          const res = await transcribeVoiceAudio(audioBlob, {
            language: langCode,
            model: "whisper-1",
          });

          if (res?.text) {
            const transcribed = res.text.trim();
            setPromptInput((prev) => (prev ? `${prev.trim()} ${transcribed}` : transcribed));
            showNotification("Voice transcribed successfully!", "success");
          } else {
            showNotification("No speech detected in audio.", "warning");
          }
        } catch (err) {
          console.error("Whisper transcription error:", err);
          showNotification(
            err?.response?.data?.message || "Failed to transcribe audio. Please try again.",
            "error",
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250); // Slice into 250ms chunks
      setIsRecording(true);
      startRecordingTimer();
    } catch (err) {
      console.error("Failed to access microphone for Whisper:", err);
      if (err.name === "NotAllowedError") {
        showNotification("Microphone access denied. Please grant permission in browser settings.", "error");
      } else {
        showNotification("Unable to initialize microphone.", "error");
      }
      setIsRecording(false);
      stopRecordingTimer();
    }
  };

  const handleToggleVoiceRecording = () => {
    if (isRecording) {
      stopVoiceRecording();
    } else {
      if (voiceModel === "whisper-1" || !SpeechRecognition) {
        handleStartWhisperVoice();
      } else {
        handleStartBrowserVoice();
      }
    }
  };

  const stopVoiceRecording = () => {
    stopRecordingTimer();
    setIsRecording(false);
    isManuallyStoppingSpeechRef.current = true;

    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.stop();
      } catch (_e) { }
      speechRecognitionRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      try {
        mediaRecorderRef.current.stop();
      } catch (_e) { }
    }
  };

  const cancelVoiceRecording = () => {
    stopRecordingTimer();
    setIsRecording(false);
    setInterimTranscript("");
    isManuallyStoppingSpeechRef.current = true;

    if (speechRecognitionRef.current) {
      try {
        speechRecognitionRef.current.abort();
      } catch (_e) { }
      speechRecognitionRef.current = null;
    }

    if (mediaRecorderRef.current) {
      audioChunksRef.current = [];
      if (mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch (_e) { }
      }
    }
  };

  const handleDeleteConversation = async (e, id) => {
    e.stopPropagation();
    try {
      await deleteStudioConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        handleNewSession();
      }
    } catch (_err) {
      showNotification("Could not delete conversation", "error");
    }
  };

  const buildVersionedArtifactState = (baseArtifact, versions = [], requestedVersion = null) => {
    if (!baseArtifact) return null;
    if (!requestedVersion) {
      return {
        ...baseArtifact,
        latestVersion: baseArtifact.currentVersion,
      };
    }
    const verSnap = (versions || []).find(
      (v) => Number(v.version) === Number(requestedVersion),
    );
    if (!verSnap) {
      return {
        ...baseArtifact,
        latestVersion: baseArtifact.currentVersion,
      };
    }
    return {
      ...baseArtifact,
      type: verSnap.schemaPayload?.type || baseArtifact.type,
      title: verSnap.schemaPayload?.title || baseArtifact.title,
      description: verSnap.schemaPayload?.summary || baseArtifact.description,
      schemaPayload: verSnap.schemaPayload || baseArtifact.schemaPayload,
      codePayload:
        verSnap.codePayload !== undefined ? verSnap.codePayload : baseArtifact.codePayload,
      currentVersion: verSnap.version,
      latestVersion: baseArtifact.currentVersion,
    };
  };

  const handleLoadLibraryArtifact = async (
    artId,
    targetTab = "preview",
    requestedVersion = null,
  ) => {
    try {
      const detail = await fetchStudioArtifactById(artId);
      if (detail?.artifact) {
        const allVersions = detail.versions || [];
        const resolvedArtifact = buildVersionedArtifactState(
          detail.artifact,
          allVersions,
          requestedVersion,
        );
        setActiveArtifact(resolvedArtifact);
        setArtifactVersions(allVersions);
        setDetachArtifactForNextTurn(false);
        setCanvasTab(targetTab);
        return resolvedArtifact;
      }
    } catch (_err) {
      showNotification("Failed to load artifact", "error");
    }
    return null;
  };

  const handleDownloadArtifactPdfById = async (artId, requestedVersion = null) => {
    if (
      activeArtifact?.id === artId &&
      (!requestedVersion || Number(activeArtifact.currentVersion) === Number(requestedVersion))
    ) {
      await exportArtifactToPdf(activeArtifact, orgBranding);
      return;
    }
    const loaded = await handleLoadLibraryArtifact(artId, "pdf", requestedVersion);
    if (loaded) {
      await exportArtifactToPdf(loaded, orgBranding);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 10 MB limit check
    const MAX_SIZE = 10 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      showNotification("File size exceeds 10MB limit. Please choose a smaller file.", "error");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    const isImage = file.type.startsWith("image/");
    const reader = new FileReader();

    if (isImage) {
      reader.onloadend = () => {
        const dataUrl = String(reader.result || "");
        setAttachedImagePreview(dataUrl);
        setAttachedImage(dataUrl);
        setAttachedFile(null);
      };
      reader.readAsDataURL(file);
    } else {
      // Non-image document: PDF, Excel, Word, TXT, MD, CSV
      const isTextFile =
        file.type.startsWith("text/") ||
        /\.(txt|md|csv|json)$/i.test(file.name);

      reader.onloadend = () => {
        const result = reader.result;
        setAttachedFile({
          name: file.name,
          size: file.size,
          type: file.type || "application/octet-stream",
          data: isTextFile ? null : String(result || ""),
          text: isTextFile ? String(result || "") : null,
        });
        setAttachedImage(null);
        setAttachedImagePreview(null);
      };

      if (isTextFile) {
        reader.readAsText(file);
      } else {
        reader.readAsDataURL(file);
      }
    }
  };

  const handleSendPrompt = async (overridePrompt = null, overrideType = null, overrideModule = null) => {
    const textToSend = String(overridePrompt ?? promptInput).trim();
    if ((!textToSend && !attachedImage && !attachedFile) || isStreaming) return;

    const effectiveType = overrideType || preferredType;
    const effectiveModule = overrideModule || moduleContext;
    if (overrideModule) setModuleContext(overrideModule);

    const optimisticUserMsg = {
      id: `temp_${Date.now()}`,
      role: "user",
      content:
        textToSend ||
        (attachedFile
          ? `Analyze attached file: ${attachedFile.name}`
          : "Analyze attached image"),
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    if (!overridePrompt) setPromptInput("");

    const imageToSend = attachedImage;
    const fileToSend = attachedFile;
    setAttachedImage(null);
    setAttachedImagePreview(null);
    setAttachedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";

    setIsStreaming(true);
    setStreamingText("");
    streamingTextRef.current = "";
    setStreamingTools([]);
    setBuildingArtifactMeta(null);
    setStreamStatus("Connecting to Metissuite AI Studio...");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamStudioTurn(
        {
          prompt: textToSend,
          conversationId: activeConversationId,
          projectId: selectedProject ? Number(selectedProject) : null,
          moduleContext: effectiveModule,
          preferredType: effectiveType,
          activeArtifactId:
            !detachArtifactForNextTurn && activeArtifact?.id
              ? activeArtifact.id
              : null,
          image: imageToSend,
          file: fileToSend,
        },
        {
          onSession: (sess) => {
            if (sess?.conversationId) {
              setActiveConversationId(sess.conversationId);
            }
          },
          onStatus: (st) => {
            setStreamStatus(st?.message || "Working...");
          },
          onToolCall: (tc) => {
            setStreamingTools((prev) => [
              ...prev,
              { tool: tc.tool, status: "running" },
            ]);
          },
          onToolResult: (tr) => {
            setStreamingTools((prev) =>
              prev.map((item) =>
                item.tool === tr.tool ? { ...item, status: tr.ok ? "done" : "error" } : item,
              ),
            );
          },
          onDelta: (chunk) => {
            streamingTextRef.current += chunk;
            setStreamingText((prev) => prev + chunk);
          },
          onArtifactBuilding: (meta) => {
            setBuildingArtifactMeta(meta);
          },
          onArtifactReady: (art) => {
            if (art) {
              setActiveArtifact(art);
              setMessages((prev) => {
                const lastAssistant = [...prev].reverse().findIndex((msg) => msg.role === "assistant");
                if (lastAssistant === -1) return prev;
                const index = prev.length - 1 - lastAssistant;
                return prev.map((msg, msgIndex) =>
                  msgIndex === index
                    ? { ...msg, artifactId: art.id, artifact: art }
                    : msg,
                );
              });
              setDetachArtifactForNextTurn(false);
              const askedForPdf = /\b(pdf|quotation|proposal|invoice|letterhead)\b/i.test(
                textToSend,
              );
              setCanvasTab(art.type === "report" && askedForPdf ? "pdf" : "preview");
              fetchStudioArtifactById(art.id)
                .then((d) => {
                  if (d?.versions) setArtifactVersions(d.versions);
                })
                .catch(() => { });
            }
          },
          onDone: (donePayload) => {
            if (donePayload?.assistantMessage) {
              setMessages((prev) => [...prev, donePayload.assistantMessage]);
            } else if (streamingTextRef.current.trim()) {
              // The current backend returns streamed text in `chunk` events
              // and only metadata in `done`; persist that text as the reply.
              setMessages((prev) => [
                ...prev,
                {
                  id: `assistant_${Date.now()}`,
                  role: "assistant",
                  content: streamingTextRef.current,
                  createdAt: new Date().toISOString(),
                  artifactId: donePayload?.artifactId || null,
                },
              ]);
            }
            if (donePayload?.quota) {
              setUsageData((prev) => ({ ...(prev || {}), quota: donePayload.quota }));
            }
            setStreamingText("");
            streamingTextRef.current = "";
            setStreamStatus("");
            setBuildingArtifactMeta(null);
            loadInitialLists();
          },
          onError: (err) => {
            const streamedReply = streamingTextRef.current.trim();
            if (streamedReply) {
              setMessages((prev) => [
                ...prev,
                {
                  id: `assistant_${Date.now()}`,
                  role: "assistant",
                  content: streamingReply,
                  createdAt: new Date().toISOString(),
                },
              ]);
            }
            setStreamingText("");
            streamingTextRef.current = "";
            showNotification(err.message || "AI Studio error", "error");
            setMessages((prev) => [
              ...prev,
              {
                id: `err_${Date.now()}`,
                role: "assistant",
                content: `⚠️ **Generation Error**: ${err.message}`,
                createdAt: new Date().toISOString(),
              },
            ]);
          },
        },
        controller.signal,
      );
    } catch (err) {
      if (err.name !== "AbortError") {
        showNotification(err.message || "Streaming failed", "error");
        setMessages((prev) => [
          ...prev,
          {
            id: `err_${Date.now()}`,
            role: "assistant",
            content: `⚠️ **Connection Error**: ${err.message}`,
            createdAt: new Date().toISOString(),
          },
        ]);
      }
    } finally {
      setIsStreaming(false);
      setStreamStatus("");
      setBuildingArtifactMeta(null);
    }
  };

  const handleSaveEditedArtifact = async (updates) => {
    if (!activeArtifact?.id) return;
    setIsSavingArtifact(true);
    try {
      const res = await updateStudioArtifact(activeArtifact.id, {
        ...updates,
        projectId: selectedProject ? Number(selectedProject) : activeArtifact.projectId,
      });
      if (res?.artifact) {
        setActiveArtifact(res.artifact);
        const detail = await fetchStudioArtifactById(res.artifact.id);
        if (detail?.versions) setArtifactVersions(detail.versions);
        setCanvasTab("preview");
        showNotification(`Saved version v${res.artifact.currentVersion}`, "success");
        loadInitialLists();
      }
    } catch (err) {
      showNotification(
        err.response?.data?.error || err.message || "Failed to save edits",
        "error",
      );
    } finally {
      setIsSavingArtifact(false);
    }
  };

  const handleRestoreVersion = async (verNum) => {
    if (!activeArtifact?.id) return;
    try {
      const res = await restoreStudioArtifactVersion(activeArtifact.id, verNum);
      if (res?.artifact) {
        setActiveArtifact(res.artifact);
        setArtifactVersions(res.versions || []);
        setCanvasTab("preview");
        showNotification(`Restored v${verNum} as v${res.artifact.currentVersion}`, "success");
      }
    } catch (err) {
      showNotification(err.response?.data?.error || "Restore failed", "error");
    }
  };

  const handleTogglePublish = async () => {
    if (!activeArtifact?.id) return;
    const nextStatus = activeArtifact.status === "published" ? "draft" : "published";
    try {
      const updated = await publishStudioArtifact(activeArtifact.id, {
        status: nextStatus,
        projectId: selectedProject ? Number(selectedProject) : activeArtifact.projectId,
      });
      if (updated) {
        setActiveArtifact(updated);
        showNotification(
          nextStatus === "published"
            ? "Published to Organization Studio Library"
            : "Unpublished back to Draft",
          "success",
        );
        loadInitialLists();
      }
    } catch (err) {
      showNotification(err.response?.data?.error || "Publish failed", "error");
    }
  };

  const handleCloudExport = async () => {
    if (!activeArtifact?.id) return;
    try {
      const res = await exportStudioArtifactCloud(activeArtifact.id);
      if (res?.url) {
        showNotification("Snapshot exported to cloud storage", "success");
        window.open(res.url, "_blank", "noopener,noreferrer");
      }
    } catch (err) {
      showNotification(err.response?.data?.error || "Cloud export failed", "error");
    }
  };

  const handleDeleteActiveArtifact = async () => {
    if (!activeArtifact?.id) return;
    try {
      await deleteStudioArtifact(activeArtifact.id);
      setActiveArtifact(null);
      setArtifactVersions([]);
      showNotification("Artifact archived", "success");
      loadInitialLists();
    } catch (_err) {
      showNotification("Could not delete artifact", "error");
    }
  };

  const handleConfirmAction = async (msgId, actionId) => {
    setActionLoadingId(actionId);
    try {
      await confirmStudioWriteAction(actionId);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
              ...m,
              pendingActions: (m.pendingActions || []).map((pa) =>
                pa.actionId === actionId ? { ...pa, resolvedStatus: "confirmed" } : pa,
              ),
            }
            : m,
        ),
      );
      showNotification("Confirmed & executed in Metissuite ERP!", "success");
      loadInitialLists();
    } catch (err) {
      const serverMsg =
        err.response?.data?.message || err.response?.data?.error || err.message || "Execution failed";
      if (String(serverMsg).toLowerCase().includes("already been confirmed")) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === msgId
              ? {
                ...m,
                pendingActions: (m.pendingActions || []).map((pa) =>
                  pa.actionId === actionId ? { ...pa, resolvedStatus: "confirmed" } : pa,
                ),
              }
              : m,
          ),
        );
        showNotification("This action was already confirmed and saved in Metissuite ERP.", "info");
      } else {
        showNotification(serverMsg, "error");
      }
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleRejectAction = async (msgId, actionId) => {
    setActionLoadingId(actionId);
    try {
      await rejectStudioWriteAction(actionId);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
              ...m,
              pendingActions: (m.pendingActions || []).map((pa) =>
                pa.actionId === actionId ? { ...pa, resolvedStatus: "rejected" } : pa,
              ),
            }
            : m,
        ),
      );
      showNotification("Pending write action cancelled", "info");
    } catch (err) {
      const serverMsg =
        err.response?.data?.message || err.response?.data?.error || "Could not cancel action";
      showNotification(serverMsg, "error");
    } finally {
      setActionLoadingId(null);
    }
  };

  // Quota meter calculations
  const tokenAllowance = Number(
    usageData?.quota?.allowance ?? organization?.aiTokenAllowance ?? 5_000_000,
  );
  const tokenBalance = Number(
    usageData?.quota?.balance ?? organization?.aiTokenBalance ?? tokenAllowance,
  );

  const tokenPctRemaining = tokenAllowance
    ? Math.min(100, Math.max(0, Math.round((tokenBalance / tokenAllowance) * 100)))
    : 100;



  if (workspaceMode === "settings") {
    return (
      <div className="flex flex-col h-[calc(100vh-76px)] min-h-[640px] bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden text-gray-900 dark:text-gray-100">
        <LyraSettingsPanel
          embedded
          onClose={() => setWorkspaceMode("studio")}
          onNavigateToWorkspace={() => setWorkspaceMode("studio")}
        />
      </div>
    );
  }

  if (workspaceMode === "classic") {
    return (
      <div className="space-y-4" style={{ "--color-primary": "#182545", "--color-secondary": "#00c1a0" }}>
        <div className="flex items-center justify-between px-5 py-3 rounded-2xl border border-slate-200 bg-slate-50 shadow-sm">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-primary">
            <div className="p-2 rounded-xl bg-primary text-white shadow-xs">
              <Calculator size={16} />
            </div>
            <span>Classic Quick Tools & House Construction Estimator</span>
          </div>
          <button
            type="button"
            onClick={() => setWorkspaceMode("studio")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-[#121c35] text-white text-xs font-semibold shadow-sm transition-all duration-150 cursor-pointer"
          >
            <Sparkles size={14} className="text-secondary" />
            Back to Metissuite AI Studio Workspace
          </button>
        </div>
        <AIStudioLegacyTools />
      </div>
    );
  }

  return (
    <div
      className="flex flex-col h-[calc(100vh-76px)] min-h-[640px] bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden text-slate-900"
      style={{ "--color-primary": "#182545", "--color-secondary": "#00c1a0" }}
    >

      {/* ─── TOP COMMAND HEADER ──────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 bg-white border-b border-slate-200/80">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="p-2 rounded-xl text-slate-500 hover:text-primary hover:bg-slate-100 transition-colors cursor-pointer"
            title="Toggle Sidebar"
          >
            {sidebarOpen ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}
          </button>

          <div className="h-5 w-px bg-slate-200" />

          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-[#182545] to-[#00c1a0] flex items-center justify-center text-white shadow-sm shrink-0">
              <Sparkles size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold text-slate-900 leading-none tracking-tight">
                  Metissuite Studio
                </h1>
                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-md bg-[#00c1a0]/10 text-[#009279] border border-[#00c1a0]/30">
                  Gen-Engine
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 leading-none">
                Dashboards · Reports · Forms · Workflows
              </p>
            </div>
          </div>
        </div>

        {/* Module Scope Selector & Practice Context */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="hidden lg:flex items-center gap-1 rounded-xl bg-slate-100 p-1 border border-slate-200/70">
            {MODULE_PILLS.map((mod) => (
              <button
                key={mod.id}
                type="button"
                onClick={() => setModuleContext(mod.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${moduleContext === mod.id
                  ? "bg-primary text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900 hover:bg-slate-200/60"
                  }`}
              >
                {mod.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setWorkspaceMode("settings")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 hover:border-slate-300 transition-colors shadow-2xs cursor-pointer"
            title="Configure Lyra Models, Modes & Preferences"
          >
            <Settings size={13} />
            <span className="hidden sm:inline">Settings</span>
          </button>

          <button
            type="button"
            onClick={() => setWorkspaceMode("settings")}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#00c1a0]/30 bg-[#00c1a0]/10 text-xs font-semibold text-[#009279] hover:bg-[#00c1a0]/20 transition-colors shadow-2xs cursor-pointer"
            title="Configure Model Context Protocol (MCP) Server Connections"
          >
            <Network size={13} />
            <span className="hidden sm:inline">MCP Tools</span>
          </button>

          {/* Organization AI Token Meter */}
          <div
            className="hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50"
            title={`AI Token Balance: ${tokenBalance.toLocaleString()} of ${tokenAllowance.toLocaleString()}`}
          >
            <span className="text-xs tabular-nums font-semibold text-slate-700">
              {compactTokens(tokenBalance)}
              <span className="text-slate-400 font-normal"> / {compactTokens(tokenAllowance)}</span>
            </span>
            <div className="w-14 h-1.5 rounded-full bg-slate-200 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${tokenPctRemaining > 25 ? "bg-gradient-to-r from-[#182545] to-[#00c1a0]" : "bg-amber-500"
                  }`}
                style={{ width: `${tokenPctRemaining}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ─── MAIN 3-COLUMN BODY ─────────────────────────────────────────────── */}
      <div className="flex flex-1 min-h-0 overflow-hidden">

        {/* LEFT SIDEBAR */}
        {sidebarOpen && !canvasExpanded && (
          <aside className="w-[280px] shrink-0 border-r border-slate-200/80 bg-slate-50/70 flex flex-col">
            <div className="p-3.5 space-y-2.5">
              <button
                type="button"
                onClick={handleNewSession}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary hover:bg-[#121c35] text-white text-xs font-semibold shadow-sm transition-all duration-150 active:scale-[0.98] cursor-pointer"
              >
                <Plus size={15} className="text-secondary" />
                New Session
              </button>

              <div className="grid grid-cols-3 rounded-xl bg-slate-200/60 p-1 text-xs font-semibold border border-slate-200/60">
                {[
                  { id: "threads", label: "Chats", Icon: MessageSquare },
                  { id: "assets", label: "Assets", Icon: FolderOpen },
                  { id: "usage", label: "Audit", Icon: Activity },
                ].map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSidebarTab(id)}
                    className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg transition-all cursor-pointer ${sidebarTab === id
                      ? "bg-white text-primary shadow-xs font-bold"
                      : "text-slate-500 hover:text-slate-800"
                      }`}
                  >
                    <Icon size={12} />
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-2.5 pb-3 space-y-1">
              {sidebarTab === "threads" && (
                <>
                  {conversations.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-12 px-3 leading-relaxed">
                      No threads yet.<br />Enter a prompt to begin.
                    </p>
                  ) : (
                    conversations.map((conv) => (
                      <div
                        key={conv.id}
                        onClick={() => handleSelectConversation(conv.id)}
                        className={`group flex items-start justify-between gap-2 px-3 py-2.5 rounded-xl cursor-pointer transition-all ${activeConversationId === conv.id
                          ? "bg-white border-l-4 border-l-secondary border border-slate-200 shadow-xs"
                          : "border border-transparent hover:bg-white hover:border-slate-200/60"
                          }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 truncate leading-tight">
                            {conv.title}
                          </div>
                          <div className="flex items-center gap-1.5 mt-1">
                            {conv.activeArtifact && (
                              <span className="text-[10px] font-bold text-secondary uppercase tracking-wide">
                                {conv.activeArtifact.type} · v{conv.activeArtifact.currentVersion}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-400">
                              {new Date(conv.updatedAt).toLocaleDateString()}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => handleDeleteConversation(e, conv.id)}
                          className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 transition-all cursor-pointer"
                          title="Delete thread"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))
                  )}
                </>
              )}

              {sidebarTab === "assets" && (
                <div className="space-y-2 px-0.5">
                  <div className="flex gap-1 p-1 bg-slate-200/60 rounded-xl text-xs">
                    {["all", "published", "mine"].map((sc) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setLibraryScope(sc)}
                        className={`flex-1 py-1 rounded-lg capitalize font-semibold transition-all cursor-pointer ${libraryScope === sc
                          ? "bg-primary text-white shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                          }`}
                      >
                        {sc}
                      </button>
                    ))}
                  </div>

                  {libraryArtifacts.length === 0 ? (
                    <p className="text-xs text-slate-400 text-center py-10">
                      No artifacts in this filter.
                    </p>
                  ) : (
                    libraryArtifacts.map((art) => (
                      <div
                        key={art.id}
                        onClick={() => handleLoadLibraryArtifact(art.id)}
                        className={`p-3 rounded-xl border cursor-pointer transition-all shadow-2xs ${activeArtifact?.id === art.id
                          ? "border-secondary/60 bg-secondary/5 shadow-xs"
                          : "border-slate-200/80 bg-white hover:border-slate-300"
                          }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-bold uppercase tracking-wide text-secondary">
                            {art.type}
                          </span>
                          <span
                            className={`text-[10px] px-2 py-0.5 rounded-md font-semibold ${art.status === "published"
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200/60"
                              : "bg-slate-100 text-slate-600"
                              }`}
                          >
                            {art.status} · v{art.currentVersion}
                          </span>
                        </div>
                        <div className="mt-1.5 text-xs font-semibold text-slate-900 line-clamp-2 leading-snug">
                          {art.title}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {sidebarTab === "usage" && (
                <div className="space-y-3 px-0.5">
                  <div className="rounded-2xl border border-slate-200/80 bg-white p-4 space-y-2.5 shadow-sm">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                      Token Quota
                    </div>
                    <div className="text-xl font-bold text-slate-900 tabular-nums leading-none">
                      {tokenBalance.toLocaleString()}
                      <span className="text-xs font-normal text-slate-400 ml-1.5">remaining</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                      <div>Artifacts <span className="font-semibold text-slate-900">{usageData?.stats?.artifactCount ?? 0}</span></div>
                      <div>Published <span className="font-semibold text-slate-900">{usageData?.stats?.publishedCount ?? 0}</span></div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-wider px-1">
                    <span>Recent Activity</span>
                    <button
                      type="button"
                      onClick={() => setWorkspaceMode("settings")}
                      className="text-primary hover:text-secondary cursor-pointer flex items-center gap-1 font-semibold transition-colors"
                    >
                      <Settings size={11} />
                      Settings &amp; Audit
                    </button>
                  </div>
                  <div className="space-y-1">
                    {(usageData?.auditLogs || []).slice(0, 15).map((log) => (
                      <div key={log.id} className="rounded-xl px-3 py-2 bg-white border border-slate-200/70 hover:border-slate-300 transition-colors shadow-2xs">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-slate-800 truncate">{log.actionType}</span>
                          <span className="text-slate-400 tabular-nums shrink-0 ml-2 font-mono">
                            {log.totalTokens ? `${log.totalTokens} tok` : log.status}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {new Date(log.createdAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* CENTER PANE */}
        {!canvasExpanded && (
          <section
            className={`flex flex-col min-w-0 ${activeArtifact
              ? "w-full lg:w-[42%] border-r border-slate-200/80"
              : "flex-1"
              } bg-slate-50/50`}
          >
            {/* Message Stream */}
            <div className="flex-1 overflow-y-auto px-5 py-6 space-y-4">
              {messages.length === 0 && !isStreaming ? (
                <div className="max-w-2xl mx-auto py-8 space-y-8">
                  <div className="space-y-3">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/5 text-primary border border-primary/15 text-xs font-semibold shadow-2xs">
                      <ShieldCheck size={13} className="text-secondary" />
                      Tenant-Isolated · RBAC Enforced · Live ERP
                    </div>
                    <h2 className="text-2xl font-bold text-slate-900 tracking-tight leading-tight">
                      Ask any enterprise question or build a live software asset
                    </h2>
                    <p className="text-sm text-slate-500 max-w-lg leading-relaxed">
                      Natural-language analytics across Invoices, Clients, Software Quotes, Procurement &amp; Enterprise KPIs — or generate live dashboards, charts, PDF reports and custom React apps.
                    </p>
                  </div>

                  {/* Conversational Analytics */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Suggested Questions
                      </span>
                      <span className="text-[11px] text-secondary font-semibold">
                        Safe Sequelize Engine
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {ANALYTICS_QUICK_QUESTIONS.map((q, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSendPrompt(q.prompt, "auto", q.module)}
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:border-secondary hover:bg-secondary/5 text-xs font-semibold text-slate-800 shadow-2xs transition-all cursor-pointer"
                        >
                          <Sparkles size={12} className="text-secondary shrink-0" />
                          <span>{q.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {STARTER_TEMPLATES.map((tpl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSendPrompt(tpl.prompt, tpl.type, tpl.module)}
                        className="text-left p-4 rounded-2xl border border-slate-200/80 bg-white hover:border-secondary/60 hover:shadow-md transition-all group shadow-xs cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-md bg-[#00c1a0]/10 text-[#009279] border border-[#00c1a0]/30">
                            {tpl.type.replace("_", " ")}
                          </span>
                          <span className="text-[10px] text-slate-400 uppercase font-semibold">
                            {tpl.module}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-slate-900 group-hover:text-primary leading-snug transition-colors">
                          {tpl.title}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 line-clamp-2 leading-relaxed">
                          {tpl.prompt}
                        </p>
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === "user";
                  return (
                    <div key={msg.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                      <div
                        className={`max-w-[90%] text-sm space-y-2.5 ${isUser
                          ? "bg-primary text-white rounded-2xl rounded-tr-none px-4 py-3 shadow-sm leading-relaxed"
                          : "bg-white border border-slate-200/80 text-slate-900 shadow-sm rounded-2xl rounded-tl-none px-4 py-3.5"
                          }`}
                      >
                        {!isUser && Array.isArray(msg.toolCalls) && msg.toolCalls.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pb-2 border-b border-slate-100">
                            {msg.toolCalls.map((tc, idx) => (
                              <span
                                key={idx}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#00c1a0]/10 text-[#009279] border border-[#00c1a0]/30"
                              >
                                <Wrench size={10} className="text-secondary" />
                                {tc.tool}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className={isUser ? "whitespace-pre-wrap leading-relaxed" : ""}>
                          {isUser ? (
                            msg.content
                          ) : (
                            <FormattedAIResponse
                              content={msg.content}
                              toolCalls={msg.toolCalls || []}
                              currency={baseCurrency}
                            />
                          )}
                        </div>

                        {/* Inline Image Preview when an assistant message references an artifact with images */}
                        {!isUser && msg.artifactId && (() => {
                          const art = (activeArtifact?.id === msg.artifactId ? activeArtifact : msg.artifact);
                          const widgets = Array.isArray(art?.schemaPayload?.widgets)
                            ? art.schemaPayload.widgets
                            : [];
                          const gallery = widgets.find((w) => w?.widgetType === "image_gallery");
                          const images = Array.isArray(gallery?.images) ? gallery.images : [];
                          if (images.length === 0) return null;

                          return (
                            <div className="pt-2">
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {images.map((img, iIdx) => (
                                  <div
                                    key={img.id || iIdx}
                                    className="group relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900/5 shadow-xs"
                                  >
                                    <img
                                      src={img.url}
                                      alt={img.caption || "Generated image"}
                                      className="w-full h-48 object-cover cursor-pointer transition-transform duration-200 group-hover:scale-105"
                                      onClick={() => handleLoadLibraryArtifact(msg.artifactId, "preview", msg.artifactVersion || null)}
                                    />
                                    <div className="p-2 bg-white/95 backdrop-blur-xs flex items-center justify-between gap-2 border-t border-slate-100">
                                      <span className="text-[11px] font-semibold text-slate-700 truncate">
                                        {img.caption || "AI Generated Visual"}
                                      </span>
                                      <a
                                        href={img.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        download
                                        className="p-1 rounded-md text-slate-500 hover:text-primary hover:bg-slate-100"
                                        title="Open full size"
                                      >
                                        <ExternalLink size={12} />
                                      </a>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()}

                        {!isUser && msg.artifactId && (
                          <div className="flex flex-wrap items-center gap-2 pt-1.5">
                            <button
                              type="button"
                              onClick={() => handleLoadLibraryArtifact(msg.artifactId, "preview", msg.artifactVersion || null)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary hover:bg-[#121c35] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                            >
                              <Eye size={13} className="text-secondary" />
                              Open Asset {msg.artifactVersion ? `(v${msg.artifactVersion})` : ""}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleLoadLibraryArtifact(msg.artifactId, "pdf", msg.artifactVersion || null)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
                            >
                              <FileText size={13} />
                              View PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadArtifactPdfById(msg.artifactId, msg.artifactVersion || null)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-secondary hover:bg-[#00a88b] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                            >
                              <Download size={13} />
                              Download
                            </button>
                          </div>
                        )}

                        {!isUser && Array.isArray(msg.pendingActions) && msg.pendingActions.map((pa) => (
                          <div
                            key={pa.actionId}
                            className="rounded-2xl border border-amber-200 dark:border-amber-800/80 bg-amber-50/80 dark:bg-amber-950/30 p-3.5 space-y-2.5 shadow-2xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                                Confirm: {pa.title}
                              </span>
                              <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                                {pa.operation} · {pa.itemCount}
                              </span>
                            </div>
                            {pa.resolvedStatus === "confirmed" ? (
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 size={14} /> Confirmed &amp; written
                              </div>
                            ) : pa.resolvedStatus === "rejected" ? (
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500">
                                <XCircle size={14} /> Cancelled
                              </div>
                            ) : (
                              <div className="flex items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  disabled={actionLoadingId === pa.actionId}
                                  onClick={() => handleConfirmAction(msg.id, pa.actionId)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50 transition-colors cursor-pointer"
                                >
                                  <CheckCircle2 size={13} />
                                  {actionLoadingId === pa.actionId ? "Executing..." : "Confirm & Execute"}
                                </button>
                                <button
                                  type="button"
                                  disabled={actionLoadingId === pa.actionId}
                                  onClick={() => handleRejectAction(msg.id, pa.actionId)}
                                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-xs font-semibold text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}

              {/* Live Streaming Bubble */}
              {isStreaming && (
                <div className="flex justify-start">
                  <div className="max-w-[90%] rounded-2xl rounded-tl-none border border-[#00c1a0]/40 bg-white px-4 py-3.5 space-y-2.5 shadow-sm">
                    <div className="flex items-center gap-2 text-xs text-primary font-semibold">
                      <Loader2 size={13} className="animate-spin text-secondary" />
                      <span>{streamStatus || "Streaming..."}</span>
                    </div>

                    {streamingTools.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {streamingTools.map((t, i) => (
                          <span
                            key={i}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[#00c1a0]/10 text-[#009279] border border-[#00c1a0]/30"
                          >
                            {t.status === "running" ? (
                              <Loader2 size={10} className="animate-spin text-primary" />
                            ) : (
                              <CheckCircle2 size={10} className="text-secondary" />
                            )}
                            {formatToolChipName(t.tool)}
                          </span>
                        ))}
                      </div>
                    )}

                    {streamingText && (
                      <FormattedAIResponse
                        content={streamingText}
                        toolCalls={streamingTools || []}
                        currency={baseCurrency}
                      />
                    )}

                    {buildingArtifactMeta && (
                      <div className="rounded-xl bg-primary/5 px-3 py-2 text-xs text-primary border border-primary/15 flex items-center gap-2">
                        <Sparkles size={13} className="animate-pulse text-secondary" />
                        <span>
                          Building <strong className="font-bold">{buildingArtifactMeta.type || "artifact"}</strong>
                          {buildingArtifactMeta.title ? `: "${buildingArtifactMeta.title}"` : "..."}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Composer Dock */}
            <div className="px-5 py-3.5 bg-white border-t border-slate-200/80 space-y-2.5">
              {activeArtifact && !detachArtifactForNextTurn && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span className="truncate text-slate-700">
                    Refining <strong className="font-bold text-primary">{activeArtifact.title}</strong> · v{activeArtifact.currentVersion}
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetachArtifactForNextTurn(true)}
                    className="text-xs font-semibold text-secondary hover:underline shrink-0 cursor-pointer"
                  >
                    New instead
                  </button>
                </div>
              )}

              {attachedImagePreview && (
                <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <img src={attachedImagePreview} alt="Attached" className="h-8 w-8 rounded-lg object-cover" />
                  <span className="text-slate-600 font-medium">Image attached</span>
                  <button
                    type="button"
                    onClick={() => { setAttachedImage(null); setAttachedImagePreview(null); }}
                    className="text-slate-400 hover:text-red-500 transition-colors cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {attachedFile && (
                <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-primary/5 border border-primary/15 text-xs">
                  <FileText size={16} className="text-primary shrink-0" />
                  <div className="flex flex-col min-w-0">
                    <span className="text-slate-800 font-semibold truncate max-w-[200px]">
                      {attachedFile.name}
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {(attachedFile.size / 1024).toFixed(1)} KB
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedFile(null)}
                    className="text-slate-400 hover:text-red-500 transition-colors cursor-pointer ml-1"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {OUTPUT_TYPES.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPreferredType(id)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${preferredType === id
                      ? "bg-primary text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                  >
                    <Icon size={12} />
                    {label}
                  </button>
                ))}
              </div>

              {/* Active Voice Recording / Transcription Banner */}
              {isRecording && (
                <div className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-xs animate-in fade-in duration-200">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="relative flex h-3 w-3">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600"></span>
                    </span>
                    <span className="font-semibold text-red-700">
                      Recording ({voiceModel === "whisper-1" ? "OpenAI Whisper" : "Web Speech"}):
                    </span>
                    <span className="font-mono font-bold text-red-800">
                      {formatVoiceDuration(recordingSeconds)}
                    </span>
                    {interimTranscript && (
                      <span className="italic text-slate-600 truncate max-w-[280px]">
                        "{interimTranscript}"
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={cancelVoiceRecording}
                      className="px-2 py-1 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-100/60 transition-colors cursor-pointer text-xs font-medium"
                      title="Discard audio"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={stopVoiceRecording}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white font-semibold transition-colors cursor-pointer text-xs shadow-xs"
                      title="Done recording"
                    >
                      <Square size={11} className="fill-current" />
                      Done
                    </button>
                  </div>
                </div>
              )}

              {isTranscribing && (
                <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <Loader2 size={14} className="animate-spin text-amber-600" />
                  <span className="font-medium">
                    Transcribing audio with OpenAI Whisper-1 neural model...
                  </span>
                </div>
              )}

              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,.pdf,.doc,.docx,.txt,.md,.xlsx,.xls,.csv"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2.5 rounded-xl text-slate-400 hover:text-primary hover:bg-slate-100 transition-colors cursor-pointer"
                  title="Attach file or image (PDF, Excel, Word, TXT, MD, CSV, Image - max 10MB)"
                >
                  <Paperclip size={18} />
                </button>

                {/* Voice-to-Text Button & Model Selector Popover */}
                <div className="relative" ref={voiceMenuRef}>
                  <div className="inline-flex items-center rounded-xl bg-slate-50 border border-slate-200 p-0.5">
                    <button
                      type="button"
                      disabled={isTranscribing}
                      onClick={handleToggleVoiceRecording}
                      className={`p-2 rounded-lg transition-all duration-150 cursor-pointer ${isRecording
                        ? "bg-red-600 text-white shadow-xs animate-pulse"
                        : "text-slate-500 hover:text-primary hover:bg-slate-100"
                        }`}
                      title={
                        isRecording
                          ? "Stop Voice Recording"
                          : `Voice-to-Text (${voiceModel === "whisper-1" ? "OpenAI Whisper" : "Web Speech API"})`
                      }
                    >
                      {isRecording ? <MicOff size={18} /> : <Mic size={18} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowVoiceMenu((prev) => !prev)}
                      className="px-1 py-2 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                      title="Voice Model & Language Settings"
                    >
                      <ChevronDown size={13} />
                    </button>
                  </div>

                  {/* Voice Model & Language Dropdown */}
                  {showVoiceMenu && (
                    <div className="absolute bottom-full mb-2 left-0 w-72 rounded-2xl bg-white border border-slate-200 shadow-xl p-3 z-50 text-xs space-y-3 animate-in fade-in zoom-in-95 duration-150">
                      <div>
                        <div className="flex items-center justify-between pb-1.5 border-b border-slate-100">
                          <span className="font-bold text-slate-800 flex items-center gap-1.5">
                            <Volume2 size={13} className="text-primary" />
                            Voice-to-Text Model
                          </span>
                          <span className="text-[10px] font-semibold text-secondary uppercase tracking-wider">
                            STT
                          </span>
                        </div>
                        <div className="space-y-1.5 pt-2">
                          {VOICE_MODELS.map((vm) => (
                            <button
                              key={vm.id}
                              type="button"
                              onClick={() => {
                                setVoiceModel(vm.id);
                                setShowVoiceMenu(false);
                              }}
                              className={`w-full text-left p-2 rounded-xl transition-all cursor-pointer flex items-start gap-2 ${voiceModel === vm.id
                                ? "bg-[#00c1a0]/10 border border-[#00c1a0]/30 text-primary"
                                : "hover:bg-slate-50 text-slate-700 border border-transparent"
                                }`}
                            >
                              <div
                                className={`mt-0.5 h-3.5 w-3.5 rounded-full border flex items-center justify-center shrink-0 ${voiceModel === vm.id
                                  ? "border-secondary bg-secondary text-white"
                                  : "border-slate-300"
                                  }`}
                              >
                                {voiceModel === vm.id && (
                                  <div className="h-1.5 w-1.5 rounded-full bg-white" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between">
                                  <span className="font-semibold">{vm.name}</span>
                                </div>
                                <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                                  {vm.description}
                                </p>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Spoken Language
                        </label>
                        <select
                          value={voiceLanguage}
                          onChange={(e) => setVoiceLanguage(e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:outline-hidden focus:ring-1 focus:ring-secondary"
                        >
                          {VOICE_LANGUAGES.map((lang) => (
                            <option key={lang.code} value={lang.code}>
                              {lang.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}
                </div>

                <textarea
                  rows={2}
                  value={promptInput}
                  onChange={(e) => setPromptInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendPrompt();
                    }
                  }}
                  placeholder={
                    activeArtifact && !detachArtifactForNextTurn
                      ? `Ask a follow-up to modify "${activeArtifact.title}"...`
                      : "Describe the dashboard, report, form, or app to build..."
                  }
                  className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-secondary/20 focus:border-secondary transition-colors"
                />

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="p-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white shadow-sm transition-colors cursor-pointer"
                    title="Stop"
                  >
                    <Square size={17} />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!promptInput.trim() && !attachedImage && !attachedFile}
                    onClick={() => handleSendPrompt()}
                    className="p-2.5 rounded-xl bg-primary hover:bg-[#121c35] disabled:opacity-40 text-white shadow-sm transition-all duration-150 active:scale-95 cursor-pointer"
                    title="Send"
                  >
                    <Send size={17} />
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* RIGHT PANE: Canvas */}
        {(activeArtifact || buildingArtifactMeta) && (
          <section className="flex-1 flex flex-col min-w-0 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-slate-200/80 bg-white">
              <div className="inline-flex rounded-xl border border-slate-200/70 bg-slate-100 p-1 text-xs font-semibold">
                {[
                  { id: "preview", label: "Preview", Icon: Eye },
                  { id: "pdf", label: "PDF", Icon: FileText },
                  { id: "edit", label: "Edit", Icon: Sliders },
                  { id: "code", label: "Source", Icon: Code2 },
                  { id: "versions", label: `v${artifactVersions.length || activeArtifact?.currentVersion || 1}`, Icon: History },
                ].map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setCanvasTab(id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all cursor-pointer ${canvasTab === id
                      ? "bg-primary text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900"
                      }`}
                  >
                    <Icon size={13} />
                    {label}
                  </button>
                ))}
              </div>

              {activeArtifact && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleTogglePublish}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${activeArtifact.status === "published"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                  >
                    <Globe size={13} />
                    {activeArtifact.status === "published" ? "Published" : "Publish"}
                  </button>

                  <button
                    type="button"
                    onClick={() => exportArtifactToPdf(activeArtifact, orgBranding)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                    title="Download PDF"
                  >
                    <Download size={13} />
                    PDF
                  </button>

                  <button
                    type="button"
                    onClick={() => exportArtifactToExcel(activeArtifact)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                    title="Export Excel"
                  >
                    <FileSpreadsheet size={13} />
                    Excel
                  </button>

                  <button
                    type="button"
                    onClick={handleCloudExport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                    title="Export to Cloud Storage"
                  >
                    <CloudUpload size={13} />
                    Cloud
                  </button>

                  <div className="w-px h-5 bg-slate-200 mx-0.5" />

                  <button
                    type="button"
                    onClick={() => setCanvasExpanded((v) => !v)}
                    className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                    title={canvasExpanded ? "Restore Split" : "Maximize"}
                  >
                    {canvasExpanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
                  </button>

                  <button
                    type="button"
                    onClick={handleDeleteActiveArtifact}
                    className="p-2 rounded-xl text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                    title="Archive"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-slate-50/50">
              {activeArtifact && activeArtifact.latestVersion && Number(activeArtifact.currentVersion) < Number(activeArtifact.latestVersion) && (
                <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-900 shadow-2xs">
                  <span>
                    Viewing <strong className="font-bold">v{activeArtifact.currentVersion}</strong> · latest is <strong className="font-bold">v{activeArtifact.latestVersion}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleLoadLibraryArtifact(activeArtifact.id, canvasTab, activeArtifact.latestVersion)}
                    className="font-bold text-amber-700 hover:underline cursor-pointer"
                  >
                    Switch to latest →
                  </button>
                </div>
              )}

              {!activeArtifact && buildingArtifactMeta ? (
                <div className="h-full flex flex-col items-center justify-center text-center p-8 space-y-3">
                  <div className="h-12 w-12 rounded-2xl bg-primary/5 flex items-center justify-center text-primary shadow-sm">
                    <Loader2 size={24} className="animate-spin text-secondary" />
                  </div>
                  <h3 className="text-base font-bold text-slate-900">
                    Building {buildingArtifactMeta.type || "asset"}...
                  </h3>
                  {buildingArtifactMeta.title && (
                    <p className="text-sm text-slate-500">{buildingArtifactMeta.title}</p>
                  )}
                </div>
              ) : activeArtifact && canvasTab === "preview" ? (
                <DynamicArtifactRenderer
                  artifact={activeArtifact}
                  currency={baseCurrency}
                  orgName={orgName}
                  orgBranding={orgBranding}
                  onQuickPrompt={(qPrompt) => handleSendPrompt(qPrompt)}
                  onViewPdf={() => setCanvasTab("pdf")}
                  onDownloadPdf={() => exportArtifactToPdf(activeArtifact, orgBranding)}
                />
              ) : activeArtifact && canvasTab === "pdf" ? (
                <div className="h-full flex flex-col space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
                    <div className="text-sm font-semibold text-slate-800">
                      {activeArtifact.title} · v{activeArtifact.currentVersion || 1}
                    </div>
                    <div className="flex items-center gap-2">
                      {pdfPreviewUrl && (
                        <a
                          href={pdfPreviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
                        >
                          <ExternalLink size={12} />
                          Open
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => exportArtifactToPdf(activeArtifact, orgBranding)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-primary hover:bg-[#121c35] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                      >
                        <Download size={12} />
                        Download
                      </button>
                    </div>
                  </div>

                  {isBuildingPdf ? (
                    <div className="flex-1 min-h-[520px] flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white space-y-2.5 shadow-sm">
                      <Loader2 size={24} className="animate-spin text-primary" />
                      <span className="text-xs font-medium text-slate-500">Rendering A4 PDF...</span>
                    </div>
                  ) : pdfPreviewUrl ? (
                    <iframe
                      src={pdfPreviewUrl}
                      title="PDF Preview"
                      className="w-full flex-1 min-h-[68vh] rounded-2xl border border-slate-200 bg-white shadow-sm"
                    />
                  ) : (
                    <div className="flex-1 min-h-[420px] flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white space-y-3 p-6 text-center shadow-sm">
                      <p className="text-sm text-slate-500">Click below to download the PDF.</p>
                      <button
                        type="button"
                        onClick={() => exportArtifactToPdf(activeArtifact, orgBranding)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary hover:bg-[#121c35] text-white text-xs font-semibold shadow-xs cursor-pointer"
                      >
                        <Download size={13} />
                        Download PDF
                      </button>
                    </div>
                  )}
                </div>
              ) : activeArtifact && canvasTab === "edit" ? (
                <ArtifactEditorPanel
                  artifact={activeArtifact}
                  onSaveEdit={handleSaveEditedArtifact}
                  isSaving={isSavingArtifact}
                />
              ) : activeArtifact && canvasTab === "code" ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">
                      {activeArtifact.codePayload ? "Sandboxed React + Schema" : "Artifact JSON Schema"}
                    </span>
                    <div className="flex gap-2">
                      {activeArtifact.codePayload && (
                        <button
                          type="button"
                          onClick={() => exportArtifactToJsx(activeArtifact)}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold hover:bg-slate-200 transition-colors shadow-2xs cursor-pointer"
                        >
                          .jsx
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => exportArtifactToJson(activeArtifact)}
                        className="px-3 py-1.5 rounded-xl bg-primary hover:bg-[#121c35] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                      >
                        .json
                      </button>
                    </div>
                  </div>

                  {activeArtifact.codePayload && (
                    <pre className="rounded-2xl bg-slate-900 text-[#00c1a0] p-4 text-xs overflow-x-auto font-mono leading-relaxed border border-slate-800 shadow-sm">
                      {activeArtifact.codePayload}
                    </pre>
                  )}

                  <pre className="rounded-2xl bg-slate-900 text-emerald-300 p-4 text-xs overflow-x-auto font-mono leading-relaxed border border-slate-800 shadow-sm">
                    {JSON.stringify(activeArtifact.schemaPayload, null, 2)}
                  </pre>
                </div>
              ) : activeArtifact && canvasTab === "versions" ? (
                <div className="space-y-3">
                  <h4 className="text-sm font-bold text-slate-900">
                    Version History
                  </h4>
                  {artifactVersions.length === 0 ? (
                    <p className="text-xs text-slate-500">Currently on initial version v{activeArtifact.currentVersion}.</p>
                  ) : (
                    artifactVersions.map((ver) => (
                      <div
                        key={ver.id}
                        className="flex items-center justify-between gap-3 p-4 rounded-2xl border border-slate-200/80 bg-white shadow-sm hover:border-secondary/40 transition-all"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-[#00c1a0]/10 text-[#009279] border border-[#00c1a0]/30 text-[10px] font-bold tabular-nums">
                              v{ver.version}
                            </span>
                            <span className="text-xs font-semibold text-slate-800 truncate">
                              {ver.changeSummary || `Version v${ver.version}`}
                            </span>
                            {ver.version === activeArtifact.currentVersion && (
                              <span className="text-[10px] font-bold uppercase tracking-wide text-secondary">Active</span>
                            )}
                          </div>
                          {ver.prompt && (
                            <p className="mt-1 text-xs text-slate-500 line-clamp-1">
                              &ldquo;{ver.prompt}&rdquo;
                            </p>
                          )}
                          <p className="mt-1 text-[10px] text-slate-400">
                            {new Date(ver.createdAt).toLocaleString()}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadLibraryArtifact(activeArtifact.id, "preview", ver.version)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs cursor-pointer"
                          >
                            <Eye size={12} />
                            Preview
                          </button>
                          {ver.version !== (activeArtifact.latestVersion || activeArtifact.currentVersion) && (
                            <button
                              type="button"
                              onClick={() => handleRestoreVersion(ver.version)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#00c1a0]/30 bg-[#00c1a0]/10 text-secondary hover:bg-[#00c1a0]/20 text-xs font-semibold transition-colors shadow-2xs cursor-pointer"
                            >
                              <RotateCcw size={12} />
                              Restore
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default LyntellAiStudioWorkspaceV1;
