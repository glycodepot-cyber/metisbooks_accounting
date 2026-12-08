import React, { useState } from "react";
import {
  Download,
  Maximize2,
  X,
  Copy,
  Check,
  Sparkles,
  Building2,
  Wand2,
  Award,
  Loader2,
} from "lucide-react";
const BACKEND_URL = "";
import { fetchStudioProxiedImageBlob } from "../../../services/aiStudioApi";

function resolveDisplayImageUrl(rawUrl = "") {
  if (!rawUrl) return "";
  if (
    rawUrl.startsWith("http://") ||
    rawUrl.startsWith("https://") ||
    rawUrl.startsWith("data:image/")
  ) {
    return rawUrl;
  }
  const serverRoot = String(BACKEND_URL || "").replace(/\/api\/admin\/?$/, "");
  return `${serverRoot}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;
}

function loadDomImage(src) {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    if (!src.startsWith("data:") && !src.startsWith("blob:")) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

const VARIATION_PROMPTS = [
  {
    label: "Wide Cinematic Banner",
    prompt: "Regenerate this visual as a wide landscape cinematic hero banner with dramatic architectural lighting",
  },
  {
    label: "3D Digital Twin Style",
    prompt: "Refine this image into an isometric 3D BIM digital twin & smart construction render",
  },
  {
    label: "Photorealistic Golden Hour",
    prompt: "Regenerate this image in ultra-photorealistic architectural photography at golden hour",
  },
];

const ImageGalleryWidget = ({
  widget,
  orgName = "Organization",
  orgBranding = null,
  onQuickPrompt,
}) => {
  const images = Array.isArray(widget?.images) ? widget.images : [];
  const [lightboxImage, setLightboxImage] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);
  const [loadedMap, setLoadedMap] = useState({});
  const [coBrandOverrides, setCoBrandOverrides] = useState({});

  const displayOrgName = orgBranding?.name || orgName || "Organization";
  const orgLogoSrc = orgBranding?.logoDataUrl || orgBranding?.logoUrl || orgBranding?.logo || null;

  const isCoBrandActive = (img, idx) => {
    const key = img.id || idx;
    if (key in coBrandOverrides) return coBrandOverrides[key];
    return Boolean(img.badgeText && img.badgeText.trim());
  };

  const toggleCoBrand = (img, idx) => {
    const key = img.id || idx;
    const current = isCoBrandActive(img, idx);
    setCoBrandOverrides((prev) => ({ ...prev, [key]: !current }));
  };

  const handleCopyUrl = async (img, idx) => {
    const fullUrl = resolveDisplayImageUrl(img.url);
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedId(img.id || idx);
      setTimeout(() => setCopiedId(null), 1800);
    } catch (_err) {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadImage = async (img, idx) => {
    const key = img.id || idx;
    setDownloadingId(key);
    const withBadge = isCoBrandActive(img, idx);
    const badgeLabel = img.badgeText?.trim() || `${displayOrgName} × Lyntell AI`;
    const safeFilename = `${String(img.caption || "lyntell-studio-visual")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48)}${withBadge ? "-cobranded" : ""}.png`;

    try {
      let objectUrl = null;
      if (img.url.startsWith("data:image/")) {
        objectUrl = img.url;
      } else {
        const blob = await fetchStudioProxiedImageBlob(img.url);
        objectUrl = URL.createObjectURL(blob);
      }

      if (!withBadge) {
        const link = document.createElement("a");
        link.href = objectUrl;
        link.download = safeFilename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        if (objectUrl.startsWith("blob:")) {
          setTimeout(() => URL.revokeObjectURL(objectUrl), 3000);
        }
        setDownloadingId(null);
        return;
      }

      // Composite high-res image + Co-Brand Partnership Ribbon on HTML5 Canvas
      const baseImg = await loadDomImage(objectUrl);
      const w = baseImg.naturalWidth || 1536;
      const h = baseImg.naturalHeight || 1024;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(baseImg, 0, 0, w, h);

      // Draw executive partnership pill at bottom-left
      const scale = Math.max(0.75, Math.min(1.4, w / 1400));
      const padX = Math.round(28 * scale);
      const padY = Math.round(28 * scale);
      const pillHeight = Math.round(68 * scale);
      const fontSize = Math.round(22 * scale);
      ctx.font = `bold ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
      const textWidth = ctx.measureText(badgeLabel).width;
      const logoSlot = Math.round(48 * scale);
      const pillWidth = Math.min(w - padX * 2, Math.round(logoSlot + textWidth + 68 * scale));
      const pillX = padX;
      const pillY = h - padY - pillHeight;

      ctx.save();
      drawRoundedRect(ctx, pillX, pillY, pillWidth, pillHeight, Math.round(16 * scale));
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.fill();
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      ctx.strokeStyle = "rgba(129, 140, 248, 0.65)";
      ctx.stroke();

      // Draw Org Logo or Monogram inside white rounded box
      const logoBoxSize = Math.round(44 * scale);
      const logoBoxX = pillX + Math.round(12 * scale);
      const logoBoxY = pillY + Math.round((pillHeight - logoBoxSize) / 2);

      drawRoundedRect(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, Math.round(10 * scale));
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      let drewLogo = false;
      if (orgLogoSrc) {
        try {
          const logoImg = await loadDomImage(orgLogoSrc);
          const inner = logoBoxSize - Math.round(8 * scale);
          const ratio = (logoImg.naturalWidth || 1) / (logoImg.naturalHeight || 1);
          const lw = ratio >= 1 ? inner : inner * ratio;
          const lh = ratio >= 1 ? inner / ratio : inner;
          ctx.drawImage(
            logoImg,
            logoBoxX + (logoBoxSize - lw) / 2,
            logoBoxY + (logoBoxSize - lh) / 2,
            lw,
            lh,
          );
          drewLogo = true;
        } catch (_logoErr) {
          drewLogo = false;
        }
      }

      if (!drewLogo) {
        drawRoundedRect(ctx, logoBoxX, logoBoxY, logoBoxSize, logoBoxSize, Math.round(10 * scale));
        ctx.fillStyle = "#4f46e5";
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        ctx.font = `bold ${Math.round(18 * scale)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const initials = displayOrgName
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0] || "")
          .join("")
          .toUpperCase();
        ctx.fillText(initials || "LY", logoBoxX + logoBoxSize / 2, logoBoxY + logoBoxSize / 2);
      }

      // Badge Text
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${fontSize}px Inter, system-ui, -apple-system, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(
        badgeLabel,
        logoBoxX + logoBoxSize + Math.round(14 * scale),
        pillY + pillHeight / 2 - Math.round(6 * scale),
      );

      ctx.fillStyle = "#a5b4fc";
      ctx.font = `600 ${Math.round(12 * scale)}px Inter, system-ui, sans-serif`;
      ctx.fillText(
        /lyntell/i.test(badgeLabel)
          ? "OFFICIAL AI STUDIO COLLABORATION"
          : "OFFICIAL ORGANIZATION STUDIO VISUAL",
        logoBoxX + logoBoxSize + Math.round(14 * scale),
        pillY + pillHeight / 2 + Math.round(14 * scale),
      );
      ctx.restore();

      const compositeUrl = canvas.toDataURL("image/png");
      const link = document.createElement("a");
      link.href = compositeUrl;
      link.download = safeFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      if (objectUrl.startsWith("blob:")) {
        setTimeout(() => URL.revokeObjectURL(objectUrl), 3000);
      }
    } catch (_err) {
      // Fallback direct browser link open/download
      const fallbackUrl = resolveDisplayImageUrl(img.url);
      const link = document.createElement("a");
      link.href = fallbackUrl;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.download = safeFilename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setDownloadingId(null);
    }
  };

  if (images.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center text-xs text-slate-500">
        No generated images available in this gallery widget.
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-2xs space-y-4">
      {(widget.title || widget.subtitle) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            {widget.title && (
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">{widget.title}</h4>
            )}
            {widget.subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{widget.subtitle}</p>
            )}
          </div>
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60">
            <Sparkles size={12} />
            AI Studio Artwork
          </span>
        </div>
      )}

      <div className={images.length > 1 ? "grid grid-cols-1 md:grid-cols-2 gap-4" : "space-y-4"}>
        {images.map((img, idx) => {
          const fullSrc = resolveDisplayImageUrl(img.url);
          const key = img.id || idx;
          const isLoaded = Boolean(loadedMap[key]);
          const showBadge = isCoBrandActive(img, idx);
          const badgeLabel = img.badgeText?.trim() || `${displayOrgName} × Lyntell AI`;

          const aspectClass =
            img.aspectRatio === "portrait"
              ? "aspect-[3/4] max-w-md mx-auto"
              : img.aspectRatio === "square"
                ? "aspect-square max-w-xl mx-auto"
                : "aspect-[16/10] w-full";

          return (
            <div
              key={key}
              className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-950/5 dark:bg-slate-950/60 flex flex-col"
            >
              {/* Artwork Canvas Frame */}
              <div className={`relative group overflow-hidden bg-slate-900 ${aspectClass}`}>
                {!isLoaded && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900 text-slate-400 animate-pulse">
                    <Sparkles size={22} className="text-indigo-400" />
                    <span className="text-xs font-medium">Loading high-resolution artwork...</span>
                  </div>
                )}

                <img
                  src={fullSrc}
                  alt={img.caption || "AI Generated Artwork"}
                  onLoad={() => setLoadedMap((prev) => ({ ...prev, [key]: true }))}
                  className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.015] ${
                    isLoaded ? "opacity-100" : "opacity-0"
                  }`}
                />

                {/* Top-right hover action buttons */}
                <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <button
                    type="button"
                    onClick={() => setLightboxImage({ ...img, fullSrc, showBadge, badgeLabel })}
                    title="Fullscreen Preview"
                    className="p-2 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white backdrop-blur-md border border-white/15 shadow-sm"
                  >
                    <Maximize2 size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyUrl(img, idx)}
                    title="Copy Image URL"
                    className="p-2 rounded-lg bg-slate-900/80 hover:bg-slate-900 text-white backdrop-blur-md border border-white/15 shadow-sm"
                  >
                    {copiedId === key ? <Check size={14} className="text-emerald-400" /> : <Copy size={14} />}
                  </button>
                </div>

                {/* Live Organization × Lyntell Co-Branding Partnership Overlay */}
                {showBadge && (
                  <div className="absolute bottom-3.5 left-3.5 right-3.5 sm:right-auto max-w-full">
                    <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-950/85 backdrop-blur-md border border-indigo-400/40 shadow-lg text-white">
                      {orgLogoSrc ? (
                        <img
                          src={orgLogoSrc}
                          alt={displayOrgName}
                          className="h-8 w-8 rounded-lg bg-white object-contain p-0.5 shrink-0"
                        />
                      ) : (
                        <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
                          <Building2 size={16} />
                        </div>
                      )}
                      <div className="min-w-0 pr-1">
                        <div className="text-xs sm:text-sm font-bold tracking-tight truncate flex items-center gap-1.5">
                          <span className="truncate">{badgeLabel}</span>
                          <Sparkles size={12} className="text-indigo-400 shrink-0" />
                        </div>
                        <div className="text-[10px] uppercase tracking-wider text-indigo-300 font-semibold">
                          {/lyntell/i.test(badgeLabel)
                            ? "Official AI Studio Collaboration"
                            : "Official Organization Studio Visual"}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Footer Controls & Metadata */}
              <div className="p-3.5 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h5 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {img.caption || "AI Generated Visual"}
                    </h5>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                      {img.aspectRatio || "landscape"} format
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleCoBrand(img, idx)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        showBadge
                          ? "bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300"
                          : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100"
                      }`}
                    >
                      <Award size={13} />
                      {showBadge ? "Co-Brand Badge On" : "Add Org × Lyntell Badge"}
                    </button>

                    <button
                      type="button"
                      disabled={downloadingId === key}
                      onClick={() => handleDownloadImage(img, idx)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-semibold shadow-2xs"
                    >
                      {downloadingId === key ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Download size={13} />
                      )}
                      {showBadge ? "Download Co-Branded PNG" : "Download PNG"}
                    </button>
                  </div>
                </div>

                {/* Quick Follow-Up Variation Chips */}
                {onQuickPrompt && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 mr-1">
                      <Wand2 size={11} />
                      Refine style:
                    </span>
                    {VARIATION_PROMPTS.map((vp, vIdx) => (
                      <button
                        key={vIdx}
                        type="button"
                        onClick={() => onQuickPrompt(vp.prompt)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 dark:hover:bg-indigo-950/50 text-slate-700 hover:text-indigo-700 dark:text-slate-300 dark:hover:text-indigo-300 transition-colors"
                      >
                        {vp.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Fullscreen Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-xs p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="relative max-w-5xl w-full max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="absolute -top-10 right-0 inline-flex items-center gap-1 text-xs font-semibold text-white/80 hover:text-white px-2.5 py-1 rounded-lg bg-white/10"
            >
              <X size={15} />
              Close
            </button>
            <div className="relative rounded-2xl overflow-hidden border border-white/15 shadow-2xl bg-slate-900">
              <img
                src={lightboxImage.fullSrc}
                alt={lightboxImage.caption || "Preview"}
                className="max-h-[80vh] w-auto object-contain"
              />
              {lightboxImage.showBadge && (
                <div className="absolute bottom-4 left-4 inline-flex items-center gap-2.5 px-4 py-2 rounded-xl bg-slate-950/85 backdrop-blur-md border border-indigo-400/40 text-white shadow-lg">
                  {orgLogoSrc ? (
                    <img
                      src={orgLogoSrc}
                      alt={displayOrgName}
                      className="h-8 w-8 rounded-lg bg-white object-contain p-0.5"
                    />
                  ) : (
                    <div className="h-8 w-8 rounded-lg bg-indigo-600 flex items-center justify-center">
                      <Building2 size={16} />
                    </div>
                  )}
                  <div>
                    <div className="text-sm font-bold">{lightboxImage.badgeLabel}</div>
                    <div className="text-[10px] uppercase tracking-wider text-indigo-300 font-semibold">
                      {/lyntell/i.test(lightboxImage.badgeLabel)
                        ? "Official AI Studio Collaboration"
                        : "Official Organization Studio Visual"}
                    </div>
                  </div>
                </div>
              )}
            </div>
            {lightboxImage.caption && (
              <p className="mt-3 text-sm font-medium text-slate-200 text-center">
                {lightboxImage.caption}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default ImageGalleryWidget;

