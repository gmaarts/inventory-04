import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Mail,
  MessageCircle,
  MessageSquare,
  Send,
  Share2,
  Smartphone,
} from 'lucide-react';
import { GearSpinner } from './GearSpinner';
import {
  detectShareCapabilities,
  loadShareSettings,
  saveShareSettings,
  shareViaSystemSheet,
  type ShareSettings,
} from '../lib/share';

interface ShareSettingsSectionProps {
  storeName: string;
}

export function ShareSettingsSection({ storeName }: ShareSettingsSectionProps) {
  const [prefs, setPrefs] = useState<ShareSettings>(() => loadShareSettings());
  const [savedFlash, setSavedFlash] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testNote, setTestNote] = useState('');
  const timerRef = useRef<number | null>(null);

  const caps = useMemo(() => detectShareCapabilities(), []);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const patchPrefs = useCallback((partial: Partial<ShareSettings>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...partial };
      saveShareSettings(next);
      return next;
    });
    setSavedFlash(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setSavedFlash(false), 1600);
  }, []);

  const handleTestShare = async () => {
    setTesting(true);
    setTestNote('');
    try {
      const text = `${prefs.defaultMessagePrefix ? `${prefs.defaultMessagePrefix.trim()}\n\n` : ''}${storeName}\nSample Receipt Test · Total: 1,500.00`;
      const res = await shareViaSystemSheet({
        title: `Test Share - ${storeName}`,
        text,
      });
      if (res.status === 'shared') {
        setTestNote('Opened your device share sheet successfully.');
      } else if (res.status === 'unsupported') {
        setTestNote(
          'This browser does not expose a native share sheet. Direct WhatsApp, Email, SMS, Telegram, Copy, and PDF buttons are available instead.',
        );
      } else if (res.status === 'error') {
        setTestNote(res.message || 'Could not test native share sheet.');
      }
    } finally {
      setTesting(false);
    }
  };

  const channelItems: Array<{
    key: keyof ShareSettings;
    label: string;
    desc: string;
    icon: typeof Share2;
    color: string;
    badge?: string;
  }> = [
    {
      key: 'allowSystemShare',
      label: 'Device Share Sheet (All Installed Apps)',
      desc: 'Opens Android/iOS/OS share menu showing WhatsApp, Gmail, Messages, AirDrop, Drive, etc.',
      icon: Smartphone,
      color: 'text-blue-600',
      badge: caps.hasNativeShare ? 'Detected' : 'Not on this browser',
    },
    {
      key: 'allowWhatsapp',
      label: 'WhatsApp',
      desc: 'Shares formatted receipts, invoices & job cards via WhatsApp app or WhatsApp Web.',
      icon: MessageCircle,
      color: 'text-emerald-600',
    },
    {
      key: 'allowEmail',
      label: 'Email',
      desc: 'Opens default mail app pre-filled with document title, customer email & summary.',
      icon: Mail,
      color: 'text-blue-700',
    },
    {
      key: 'allowSms',
      label: 'SMS / Messages',
      desc: 'Sends compact receipt or job card details via the phone SMS app.',
      icon: MessageSquare,
      color: 'text-slate-700',
    },
    {
      key: 'allowTelegram',
      label: 'Telegram',
      desc: 'Shares document text directly through Telegram.',
      icon: Send,
      color: 'text-sky-600',
    },
    {
      key: 'allowCopy',
      label: 'Copy Text Summary',
      desc: 'Copies a clean formatted message to clipboard for pasting into any app.',
      icon: Copy,
      color: 'text-slate-600',
    },
    {
      key: 'allowDownloadPdf',
      label: 'Download PDF File',
      desc: 'Lets staff save a shareable PDF file straight from the Share menu.',
      icon: Download,
      color: 'text-indigo-600',
    },
  ];

  return (
    <div className="space-y-3.5 text-xs">
      {/* Master Toggle: Activate / Deactivate Share Button on All Printables */}
      <div
        className={`border rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          prefs.enabled ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-300'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 font-display font-semibold text-slate-900">
            <Share2 className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Show Share Button on All Printables</span>
            {savedFlash && (
              <span className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
                <Check className="w-3 h-3" />
                <span>Saved</span>
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 max-w-2xl">
            {prefs.enabled
              ? 'Active: Displays a Share button on receipts, invoices, quotes, delivery/credit notes, job cards, Z-reports, summary reports, and barcode labels.'
              : 'Deactivated: Hides the Share button across all printable documents and barcode label modals on this device.'}
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 shrink-0 cursor-pointer select-none">
          <span className="text-[11px] font-medium text-slate-700">
            {prefs.enabled ? 'On' : 'Off (Hidden)'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.enabled}
            onClick={() => patchPrefs({ enabled: !prefs.enabled })}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
              prefs.enabled ? 'bg-blue-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                prefs.enabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </label>
      </div>

      {/* Device Detection Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <div className="border border-slate-200 rounded-lg bg-white px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">Device Detected</div>
          <div className="font-semibold text-slate-900 mt-0.5 truncate">{caps.platformHint}</div>
        </div>
        <div className="border border-slate-200 rounded-lg bg-white px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">Native Share Sheet</div>
          <div
            className={`font-semibold mt-0.5 ${
              caps.hasNativeShare ? 'text-emerald-700' : 'text-slate-600'
            }`}
          >
            {caps.hasNativeShare ? 'Available' : 'Web Fallback'}
          </div>
        </div>
        <div className="border border-slate-200 rounded-lg bg-white px-3 py-2">
          <div className="text-[10px] uppercase tracking-wide text-slate-500">PDF Attachments</div>
          <div
            className={`font-semibold mt-0.5 ${
              caps.hasFileShare ? 'text-emerald-700' : 'text-slate-600'
            }`}
          >
            {caps.hasFileShare ? 'Supported' : 'Download / Link'}
          </div>
        </div>
        <div className="border border-slate-200 rounded-lg bg-white px-3 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[10px] uppercase tracking-wide text-slate-500">Clipboard</div>
            <div className="font-semibold text-slate-900 mt-0.5">
              {caps.hasClipboard ? 'Ready' : 'Fallback'}
            </div>
          </div>
          <button
            type="button"
            disabled={testing || !prefs.enabled}
            onClick={() => void handleTestShare()}
            className="h-7 px-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-45 text-slate-700 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            {testing ? <GearSpinner className="w-3 h-3 text-blue-600" /> : <Share2 className="w-3 h-3" />}
            <span>{testing ? 'Sharing...' : 'Test'}</span>
          </button>
        </div>
      </div>

      {testNote && (
        <div className="px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 text-[11px] text-blue-800 flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{testNote}</span>
        </div>
      )}

      {/* Channel Toggles & Behavior */}
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 gap-3.5 ${
          prefs.enabled ? '' : 'opacity-50 pointer-events-none'
        }`}
      >
        <div className="lg:col-span-7 border border-slate-200 rounded-lg bg-white overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
            <div className="font-display font-semibold text-slate-900">Share Channels</div>
            <div className="text-[11px] text-slate-500">
              Choose which sharing options appear when staff press Share on any printable.
            </div>
          </div>
          <div className="divide-y divide-slate-100">
            {channelItems.map((item) => {
              const Icon = item.icon;
              const checked = Boolean(prefs[item.key]);
              return (
                <label
                  key={item.key}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50/60"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${item.color}`} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 font-medium text-slate-900">
                        <span>{item.label}</span>
                        {item.badge && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              caps.hasNativeShare
                                ? 'bg-emerald-100 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500">{item.desc}</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => patchPrefs({ [item.key]: e.target.checked })}
                    className="shrink-0"
                  />
                </label>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 border border-slate-200 rounded-lg bg-white overflow-hidden">
          <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
            <div className="font-display font-semibold text-slate-900">
              Behavior &amp; Message Format
            </div>
            <div className="text-[11px] text-slate-500">
              Customize how documents are shared on phones, tablets, and desktops.
            </div>
          </div>
          <div className="p-3.5 space-y-3 text-[11px] text-slate-700">
            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={prefs.preferSystemShareOnMobile}
                onChange={(e) => patchPrefs({ preferSystemShareOnMobile: e.target.checked })}
              />
              <div>
                <div className="font-medium text-slate-900">
                  Prioritize installed phone apps on mobile
                </div>
                <div className="text-[10px] text-slate-500">
                  On Android/iOS phones, tapping Share opens the OS share sheet directly so all
                  installed apps appear right away.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={prefs.attachPdfWhenSupported}
                onChange={(e) => patchPrefs({ attachPdfWhenSupported: e.target.checked })}
              />
              <div>
                <div className="font-medium text-slate-900">
                  Attach PDF file when supported
                </div>
                <div className="text-[10px] text-slate-500">
                  Sends a real PDF receipt/invoice/label sheet into WhatsApp, Email, Drive, etc.
                  whenever the phone browser supports file sharing.
                </div>
              </div>
            </label>

            <label className="flex items-start gap-2 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={prefs.includeStoreFooter}
                onChange={(e) => patchPrefs({ includeStoreFooter: e.target.checked })}
              />
              <div>
                <div className="font-medium text-slate-900">Include store contact &amp; M-Pesa footer</div>
                <div className="text-[10px] text-slate-500">
                  Appends phone, email, website, payment number, and receipt footer message.
                </div>
              </div>
            </label>

            <div className="pt-1 border-t border-slate-100">
              <label className="block font-medium text-slate-800 mb-1">
                Default Intro Message (optional)
              </label>
              <textarea
                rows={3}
                value={prefs.defaultMessagePrefix}
                onChange={(e) => patchPrefs({ defaultMessagePrefix: e.target.value })}
                placeholder="e.g. Thank you for shopping with us! Here is your document summary:"
                className="w-full p-2 bg-white border border-slate-200 rounded text-[11px] resize-y"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
