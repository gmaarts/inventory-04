import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Image as ImageIcon,
  Mail,
  MessageCircle,
  MessageSquare,
  RefreshCw,
  Send,
  Share2,
  X,
} from 'lucide-react';
import { GearSpinner } from './GearSpinner';
import { authFetch } from '../lib/firebase';
import {
  copyImageBlobToClipboard,
  copyShareText,
  detectShareCapabilities,
  downloadDocumentFile,
  fileToBase64,
  formatFileSize,
  loadShareSettings,
  openEmailDraft,
  openSmsShare,
  openTelegramApp,
  openWhatsAppChat,
  shareViaSystemSheet,
  type BuiltDocumentAsset,
  type PrintableShareBundle,
} from '../lib/share';

interface ShareDocumentModalProps {
  bundle: PrintableShareBundle;
  buildPdfFile: () => Promise<BuiltDocumentAsset>;
  onClose: () => void;
}

type BusyAction = 'build' | 'system' | 'whatsapp' | 'email' | 'telegram' | 'sms' | 'copy_img' | 'copy_sms' | 'pdf' | null;

export function ShareDocumentModal({
  bundle,
  buildPdfFile,
  onClose,
}: ShareDocumentModalProps) {
  const shareSettings = useMemo(() => loadShareSettings(), []);
  const caps = useMemo(() => detectShareCapabilities(), []);

  const [phone, setPhone] = useState(bundle.recipientPhone);
  const [email, setEmail] = useState(bundle.recipientEmail);
  const [smsText, setSmsText] = useState(bundle.text);
  const [showSmsComposer, setShowSmsComposer] = useState(false);

  const [asset, setAsset] = useState<BuiltDocumentAsset | null>(null);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [gatewayStatus, setGatewayStatus] = useState<{ smtpReady: boolean; smsReady: boolean }>({
    smtpReady: false,
    smsReady: false,
  });

  const [busyAction, setBusyAction] = useState<BusyAction>('build');
  const [copiedImg, setCopiedImg] = useState(false);
  const [copiedSms, setCopiedSms] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(
    null,
  );

  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const buildPdfRef = useRef(buildPdfFile);
  buildPdfRef.current = buildPdfFile;

  const prepareDocument = async (): Promise<BuiltDocumentAsset | null> => {
    setBusyAction('build');
    setBuildError(null);
    try {
      const built = await buildPdfRef.current();
      setAsset(built);
      return built;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not build PDF document.';
      setBuildError(msg);
      setFeedback({ type: 'err', text: msg });
      return null;
    } finally {
      setBusyAction(null);
    }
  };

  useEffect(() => {
    let active = true;

    // 1. Check server-side SMTP Email & SMS Gateway readiness
    authFetch('/api/share/status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) {
          setGatewayStatus({
            smtpReady: Boolean(data.smtpReady),
            smsReady: Boolean(data.smsReady),
          });
        }
      })
      .catch(() => undefined);

    // 2. Build the exact designed PDF & preview image immediately once on open
    setBusyAction('build');
    setBuildError(null);
    buildPdfRef
      .current()
      .then((built) => {
        if (!active) return;
        setAsset(built);
        setBusyAction(null);
      })
      .catch((err) => {
        if (!active) return;
        setBuildError(err instanceof Error ? err.message : 'Could not build PDF document.');
        setBusyAction(null);
      });

    return () => {
      active = false;
    };
  }, []);

  const ensureAsset = async (): Promise<BuiltDocumentAsset | null> => {
    if (asset) return asset;
    return prepareDocument();
  };

  const canNativeFileShare = shareSettings.allowSystemShare && caps.hasFileShare;

  const handleSystemShare = async (channel: 'system' | 'whatsapp' | 'telegram' = 'system') => {
    setBusyAction(channel);
    setFeedback(null);
    try {
      const built = await ensureAsset();
      if (!built) return;
      const res = await shareViaSystemSheet({
        title: bundle.title,
        file: built.file,
      });
      if (res.status === 'shared') {
        setFeedback({ type: 'ok', text: `Shared ${built.filename}.` });
      } else if (res.status === 'unsupported' || res.status === 'error') {
        // If native file share isn't available on this device/browser, deliver real file directly
        downloadDocumentFile(built.file, built.filename);
        const copied = built.imageBlob ? await copyImageBlobToClipboard(built.imageBlob) : false;
        setFeedback({
          type: 'warn',
          text: copied
            ? `Saved ${built.filename} & copied receipt image — paste or attach it in your app.`
            : `Saved ${built.filename} — attach it directly in your chosen app.`,
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleWhatsApp = async () => {
    setFeedback(null);
    if (caps.hasFileShare && !phone.trim()) {
      await handleSystemShare('whatsapp');
      return;
    }
    setBusyAction('whatsapp');
    try {
      const built = await ensureAsset();
      if (!built) return;
      if (caps.hasFileShare && caps.isMobile) {
        const res = await shareViaSystemSheet({
          title: bundle.title,
          file: built.file,
        });
        if (res.status === 'shared') {
          setFeedback({ type: 'ok', text: `Shared ${built.filename} to WhatsApp.` });
          return;
        }
        if (res.status === 'cancelled') return;
      }
      // Desktop / fallback: save actual PDF + copy PNG image + open chat (no plain-text dump)
      downloadDocumentFile(built.file, built.filename);
      const copied = built.imageBlob ? await copyImageBlobToClipboard(built.imageBlob) : false;
      openWhatsAppChat(phone);
      setFeedback({
        type: 'ok',
        text: copied
          ? `PDF downloaded & receipt image copied. In WhatsApp, press Ctrl+V (paste) or attach ${built.filename}.`
          : `Downloaded ${built.filename}. Attach the PDF file inside your WhatsApp chat.`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTelegram = async () => {
    setFeedback(null);
    setBusyAction('telegram');
    try {
      const built = await ensureAsset();
      if (!built) return;
      if (caps.hasFileShare && caps.isMobile) {
        const res = await shareViaSystemSheet({
          title: bundle.title,
          file: built.file,
        });
        if (res.status === 'shared') {
          setFeedback({ type: 'ok', text: `Shared ${built.filename} to Telegram.` });
          return;
        }
        if (res.status === 'cancelled') return;
      }
      downloadDocumentFile(built.file, built.filename);
      const copied = built.imageBlob ? await copyImageBlobToClipboard(built.imageBlob) : false;
      openTelegramApp();
      setFeedback({
        type: 'ok',
        text: copied
          ? `PDF downloaded & receipt image copied. Paste or attach ${built.filename} in Telegram.`
          : `Downloaded ${built.filename}. Attach the PDF file inside Telegram.`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleEmail = async () => {
    setFeedback(null);
    const cleanEmail = email.trim();

    // 1. Direct SMTP Email with actual PDF attachment when configured
    if (gatewayStatus.smtpReady) {
      if (!cleanEmail) {
        setFeedback({ type: 'warn', text: 'Enter the recipient email address to send the PDF directly.' });
        emailInputRef.current?.focus();
        return;
      }
      setBusyAction('email');
      try {
        const built = await ensureAsset();
        if (!built) return;
        const pdfBase64 = await fileToBase64(built.file);
        const res = await authFetch('/api/share/email', {
          method: 'POST',
          body: JSON.stringify({
            toEmail: cleanEmail,
            subject: bundle.title,
            filename: built.filename,
            pdfBase64,
            note: `Please find attached your PDF document (${built.filename}).`,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || 'Could not send email with PDF attachment.');
        }
        setFeedback({
          type: 'ok',
          text: data?.message || `PDF document sent to ${cleanEmail}.`,
        });
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'Email sending failed.',
        });
      } finally {
        setBusyAction(null);
      }
      return;
    }

    // 2. Native mobile share sheet with PDF file attached
    setBusyAction('email');
    try {
      const built = await ensureAsset();
      if (!built) return;
      if (caps.hasFileShare && caps.isMobile && !cleanEmail) {
        const res = await shareViaSystemSheet({
          title: bundle.title,
          file: built.file,
        });
        if (res.status === 'shared') {
          setFeedback({ type: 'ok', text: `Shared ${built.filename} via email app.` });
          return;
        }
        if (res.status === 'cancelled') return;
      }
      // 3. Download exact PDF + open email compose pre-addressed (no plain-text receipt body)
      downloadDocumentFile(built.file, built.filename);
      openEmailDraft(bundle.title, built.filename, cleanEmail);
      setFeedback({
        type: 'ok',
        text: `Downloaded ${built.filename}. Attach it in your email draft (or configure Settings → Email / SMTP for 1-click PDF emailing).`,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSendSms = async () => {
    setFeedback(null);
    const cleanPhone = phone.trim();
    if (!smsText.trim()) {
      setFeedback({ type: 'warn', text: 'Enter the SMS message to send.' });
      return;
    }

    if (gatewayStatus.smsReady && cleanPhone) {
      setBusyAction('sms');
      try {
        const res = await authFetch('/api/share/sms', {
          method: 'POST',
          body: JSON.stringify({
            phone: cleanPhone,
            message: smsText.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || 'Could not send SMS.');
        }
        setFeedback({ type: 'ok', text: data?.message || `SMS sent to ${cleanPhone}.` });
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : 'SMS sending failed.',
        });
      } finally {
        setBusyAction(null);
      }
      return;
    }

    if (!cleanPhone && gatewayStatus.smsReady) {
      setFeedback({ type: 'warn', text: 'Enter a phone number to send via SMS gateway.' });
      phoneInputRef.current?.focus();
      return;
    }

    openSmsShare(smsText, cleanPhone);
    setFeedback({ type: 'ok', text: 'Opened your device SMS app with the structured message.' });
  };

  const handleCopyImage = async () => {
    setBusyAction('copy_img');
    setFeedback(null);
    try {
      const built = await ensureAsset();
      if (!built) return;
      if (!built.imageBlob) {
        setFeedback({
          type: 'warn',
          text: 'Image copy is unavailable for this PDF. Use Download PDF instead.',
        });
        return;
      }
      const ok = await copyImageBlobToClipboard(built.imageBlob);
      if (ok) {
        setCopiedImg(true);
        setFeedback({
          type: 'ok',
          text: 'Receipt image copied! Press Ctrl+V / Paste in WhatsApp, Telegram, or Email.',
        });
        window.setTimeout(() => setCopiedImg(false), 2400);
      } else {
        setFeedback({
          type: 'warn',
          text: 'Browser blocked image clipboard. Use Download PDF to attach the file.',
        });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleCopySms = async () => {
    setBusyAction('copy_sms');
    setFeedback(null);
    try {
      const ok = await copyShareText(smsText);
      if (ok) {
        setCopiedSms(true);
        setFeedback({ type: 'ok', text: 'SMS message copied to clipboard.' });
        window.setTimeout(() => setCopiedSms(false), 2200);
      } else {
        setFeedback({ type: 'warn', text: 'Could not copy automatically. Select the SMS text.' });
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadPdf = async () => {
    setBusyAction('pdf');
    setDownloaded(false);
    setFeedback(null);
    try {
      const built = await ensureAsset();
      if (!built) return;
      downloadDocumentFile(built.file, built.filename);
      setDownloaded(true);
      setFeedback({ type: 'ok', text: `Downloaded ${built.filename}.` });
      window.setTimeout(() => setDownloaded(false), 2400);
    } finally {
      setBusyAction(null);
    }
  };

  const isBusy = busyAction !== null;

  return (
    <div
      className="fixed inset-0 bg-slate-950/60 z-[85] flex items-center justify-center p-3 print:hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Share2 className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-display font-semibold text-slate-900 truncate">
                Share Document
              </h3>
              <p className="text-[11px] text-slate-500 truncate">{bundle.title}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
          {/* Prepared Document Preview Card */}
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-3">
            <div className="w-16 h-20 rounded border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0">
              {busyAction === 'build' ? (
                <GearSpinner className="w-5 h-5 text-blue-600" />
              ) : asset?.previewUrl ? (
                <img
                  src={asset.previewUrl}
                  alt="Document preview"
                  className="w-full h-full object-contain object-top bg-white"
                />
              ) : (
                <FileText className="w-6 h-6 text-slate-400" />
              )}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono font-semibold text-slate-900 text-[11px] truncate">
                  {asset?.filename || bundle.filename}
                </span>
              </div>
              {busyAction === 'build' ? (
                <div className="text-[11px] text-blue-700 font-medium">
                  Rendering designed PDF...
                </div>
              ) : buildError ? (
                <div className="flex items-center gap-2 text-[11px] text-red-700">
                  <span className="truncate">{buildError}</span>
                  <button
                    type="button"
                    onClick={() => void prepareDocument()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 border border-red-200 bg-white rounded text-[10px] font-medium cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Retry</span>
                  </button>
                </div>
              ) : asset ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-600">
                  <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                    <CheckCircle2 className="w-3 h-3" />
                    {asset.usedVisualCapture === false ? 'PDF Ready' : 'Designed PDF Ready'}
                  </span>
                  <span className="font-mono text-slate-500">{formatFileSize(asset.file.size)}</span>
                  <span className="text-slate-400">·</span>
                  <span>{caps.platformHint}</span>
                </div>
              ) : null}
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
                <span>
                  Email:{' '}
                  <strong className={gatewayStatus.smtpReady ? 'text-emerald-700' : 'text-slate-700'}>
                    {gatewayStatus.smtpReady ? 'Direct PDF ready' : 'Download + Draft'}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  SMS:{' '}
                  <strong className={gatewayStatus.smsReady ? 'text-emerald-700' : 'text-slate-700'}>
                    {gatewayStatus.smsReady ? 'Gateway ready' : 'Device SMS app'}
                  </strong>
                </span>
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={`px-3 py-2 rounded-lg border text-[11px] flex items-start gap-2 ${
                feedback.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : feedback.type === 'warn'
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {feedback.type === 'ok' ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Primary Native Device Share Sheet Button (Phones / Supported Browsers) */}
          {canNativeFileShare && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void handleSystemShare('system')}
              className="w-full h-10 px-4 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {busyAction === 'system' ? (
                <GearSpinner className="w-4 h-4" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>
                {busyAction === 'system'
                  ? 'Opening Share...'
                  : 'Share PDF via Device Apps (All Installed)'}
              </span>
            </button>
          )}

          {/* Recipient Inputs */}
          {(shareSettings.allowWhatsapp || shareSettings.allowSms || shareSettings.allowEmail) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(shareSettings.allowWhatsapp || shareSettings.allowSms) && (
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    Phone (WhatsApp / SMS)
                  </label>
                  <input
                    ref={phoneInputRef}
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 0712345678"
                    className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded font-mono text-[11px]"
                  />
                </div>
              )}
              {shareSettings.allowEmail && (
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-0.5">
                    Recipient Email {gatewayStatus.smtpReady ? '(sends PDF directly)' : ''}
                  </label>
                  <input
                    ref={emailInputRef}
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="customer@example.com"
                    className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded text-[11px]"
                  />
                </div>
              )}
            </div>
          )}

          {/* Document Sharing Channels Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {shareSettings.allowEmail && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleEmail()}
                className="h-9 px-2.5 border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 text-blue-800 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busyAction === 'email' ? (
                  <GearSpinner className="w-3.5 h-3.5" />
                ) : (
                  <Mail className="w-3.5 h-3.5" />
                )}
                <span>
                  {busyAction === 'email'
                    ? 'Sending...'
                    : gatewayStatus.smtpReady
                      ? 'Email PDF'
                      : 'Email'}
                </span>
              </button>
            )}
            {shareSettings.allowWhatsapp && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleWhatsApp()}
                className="h-9 px-2.5 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busyAction === 'whatsapp' ? (
                  <GearSpinner className="w-3.5 h-3.5" />
                ) : (
                  <MessageCircle className="w-3.5 h-3.5" />
                )}
                <span>{busyAction === 'whatsapp' ? 'Preparing...' : 'WhatsApp PDF'}</span>
              </button>
            )}
            {shareSettings.allowTelegram && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleTelegram()}
                className="h-9 px-2.5 border border-sky-200 bg-sky-50 hover:bg-sky-100 disabled:opacity-50 text-sky-800 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busyAction === 'telegram' ? (
                  <GearSpinner className="w-3.5 h-3.5" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>{busyAction === 'telegram' ? 'Preparing...' : 'Telegram PDF'}</span>
              </button>
            )}
            {shareSettings.allowCopy && (
              <button
                type="button"
                disabled={isBusy || !asset?.imageBlob}
                onClick={() => void handleCopyImage()}
                className="h-9 px-2.5 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                title="Copy the designed receipt image to paste into WhatsApp, Email, or Telegram"
              >
                {busyAction === 'copy_img' ? (
                  <GearSpinner className="w-3.5 h-3.5" />
                ) : copiedImg ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5 text-slate-600" />
                )}
                <span>
                  {busyAction === 'copy_img'
                    ? 'Copying...'
                    : copiedImg
                      ? 'Copied Image'
                      : 'Copy Image'}
                </span>
              </button>
            )}
            {shareSettings.allowDownloadPdf && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleDownloadPdf()}
                className="h-9 px-2.5 border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-800 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {busyAction === 'pdf' ? (
                  <GearSpinner className="w-3.5 h-3.5 text-blue-600" />
                ) : downloaded ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                )}
                <span>
                  {busyAction === 'pdf'
                    ? 'Saving...'
                    : downloaded
                      ? 'Saved PDF'
                      : 'Download PDF'}
                </span>
              </button>
            )}
            {shareSettings.allowSms && (
              <button
                type="button"
                onClick={() => setShowSmsComposer((prev) => !prev)}
                className={`h-9 px-2.5 border rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                  showSmsComposer
                    ? 'border-slate-800 bg-slate-800 text-white'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>SMS Message</span>
              </button>
            )}
          </div>

          {/* Structured Message Composer — ONLY for SMS */}
          {shareSettings.allowSms && showSmsComposer && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[11px] font-semibold text-slate-800">
                  Structured SMS Message
                </label>
                <span className="text-[10px] font-mono text-slate-500">
                  {smsText.length} chars
                </span>
              </div>
              <textarea
                rows={6}
                value={smsText}
                onChange={(e) => setSmsText(e.target.value)}
                className="w-full p-2 bg-white border border-slate-200 rounded-lg font-mono text-[11px] leading-relaxed text-slate-800 resize-y"
              />
              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleCopySms()}
                  className="h-7 px-2.5 border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-50 text-slate-700 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  {busyAction === 'copy_sms' ? (
                    <GearSpinner className="w-3 h-3" />
                  ) : copiedSms ? (
                    <Check className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedSms ? 'Copied' : 'Copy SMS'}</span>
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleSendSms()}
                  className="h-7 px-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {busyAction === 'sms' ? (
                    <GearSpinner className="w-3 h-3" />
                  ) : (
                    <MessageSquare className="w-3 h-3" />
                  )}
                  <span>
                    {busyAction === 'sms'
                      ? 'Sending...'
                      : gatewayStatus.smsReady
                        ? 'Send SMS Now'
                        : 'Open SMS App'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10px] text-slate-500">
            Channels: Settings → Sharing &amp; Channels
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-7 px-3 border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 rounded text-xs font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
