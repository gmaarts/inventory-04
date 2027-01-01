import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Bluetooth,
  Cable,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Globe,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Server,
  Trash2,
  Usb,
  Wifi,
  X,
} from 'lucide-react';
import { GearSpinner } from './GearSpinner';
import {
  addPrinter,
  buildEscPosTestBytes,
  CONNECTION_LABELS,
  discoverAllPrinters,
  ENGINE_LABELS,
  getDefaultPrinter,
  getHardwareApiSupport,
  loadPrinters,
  loadPrinterSettings,
  pairWebBluetoothPrinter,
  pairWebSerialPrinter,
  pairWebUsbPrinter,
  PAPER_LABELS,
  removePrinter,
  savePrinterSettings,
  sendRawEscPosToPrinter,
  setDefaultPrinter,
  SOURCE_LABELS,
  subscribePrinterHardwareChanges,
  triggerSmoothPrint,
  updatePrinter,
  type DiscoveredPrinter,
  type PrinterConnection,
  type PrinterDiscoveryReport,
  type PrinterDiscoverySource,
  type PrinterPaperSize,
  type PrinterSettings,
  type PrintEngineMode,
  type SavedPrinter,
} from '../lib/printers';

interface PrinterSettingsSectionProps {
  storeName: string;
}

const SOURCE_ORDER: PrinterDiscoverySource[] = [
  'webusb',
  'webserial',
  'webbluetooth',
  'system_os',
  'local_bridge',
];

function SourceIcon({
  source,
  className = 'w-3.5 h-3.5',
}: {
  source: PrinterDiscoverySource;
  className?: string;
}) {
  if (source === 'webusb') return <Usb className={className} />;
  if (source === 'webserial') return <Cable className={className} />;
  if (source === 'webbluetooth') return <Bluetooth className={className} />;
  if (source === 'system_os') return <Server className={className} />;
  return <Globe className={className} />;
}

export function PrinterSettingsSection({ storeName }: PrinterSettingsSectionProps) {
  const [printers, setPrinters] = useState<SavedPrinter[]>(() => loadPrinters());
  const [prefs, setPrefs] = useState<PrinterSettings>(() => loadPrinterSettings());
  const [bridgeDraft, setBridgeDraft] = useState<string>(() => loadPrinterSettings().bridgeUrl);
  const [report, setReport] = useState<PrinterDiscoveryReport | null>(null);
  const [scanning, setScanning] = useState(false);
  const [testingBridge, setTestingBridge] = useState(false);
  const [pairing, setPairing] = useState<'usb' | 'serial' | 'bluetooth' | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [printingTestPage, setPrintingTestPage] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(
    null,
  );
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualConn, setManualConn] = useState<PrinterConnection>('system');
  const [manualPaper, setManualPaper] = useState<PrinterPaperSize>('80mm');
  const [manualAddress, setManualAddress] = useState('');
  const [manualDefault, setManualDefault] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editConn, setEditConn] = useState<PrinterConnection>('system');
  const [editPaper, setEditPaper] = useState<PrinterPaperSize>('80mm');
  const [editAddress, setEditAddress] = useState('');

  const [showGuide, setShowGuide] = useState(false);
  const [savedPrefsFlash, setSavedPrefsFlash] = useState(false);
  const flashTimerRef = useRef<number | null>(null);
  const bridgeUrlRef = useRef<string>(prefs.bridgeUrl);
  const testSheetRef = useRef<HTMLDivElement | null>(null);

  const support = useMemo(() => getHardwareApiSupport(), []);
  const defaultPrinter = getDefaultPrinter(printers);

  useEffect(() => {
    bridgeUrlRef.current = prefs.bridgeUrl;
  }, [prefs.bridgeUrl]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const flashSaved = useCallback(() => {
    setSavedPrefsFlash(true);
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setSavedPrefsFlash(false), 1600);
  }, []);

  const patchPrefs = useCallback(
    (partial: Partial<PrinterSettings>) => {
      setPrefs((prev) => {
        const next = { ...prev, ...partial };
        savePrinterSettings(next);
        if (partial.bridgeUrl !== undefined) {
          bridgeUrlRef.current = next.bridgeUrl;
        }
        return next;
      });
      flashSaved();
    },
    [flashSaved],
  );

  const runScan = useCallback(async (bridgeUrlOverride?: string, isBridgeCheck = false) => {
    if (isBridgeCheck) {
      setTestingBridge(true);
    } else {
      setScanning(true);
    }
    try {
      const targetUrl = (bridgeUrlOverride ?? bridgeUrlRef.current).trim();
      const res = await discoverAllPrinters({
        bridgeUrl: targetUrl,
        includeSystemApi: true,
      });
      setReport(res);
      if (isBridgeCheck) {
        const br = res.channels.local_bridge;
        setFeedback({
          type: br.state === 'ready' ? 'ok' : br.state === 'empty' ? 'warn' : 'warn',
          text: targetUrl
            ? `Bridge check (${targetUrl}): ${br.message}`
            : 'Enter a Local Print Bridge URL to test.',
        });
      }
      return res;
    } finally {
      if (isBridgeCheck) {
        setTestingBridge(false);
      } else {
        setScanning(false);
      }
    }
  }, []);

  // Auto-scan only when App Printer Manager is ON (never on keystrokes)
  useEffect(() => {
    if (!prefs.useAppPrinterManager) return;
    void runScan();
    const unsub = subscribePrinterHardwareChanges(() => {
      void runScan();
    });
    return unsub;
  }, [runScan, prefs.useAppPrinterManager]);

  const handleSaveAndTestBridge = async () => {
    const cleaned = bridgeDraft.trim();
    patchPrefs({ bridgeUrl: cleaned });
    await runScan(cleaned, true);
  };

  const handlePair = async (kind: 'usb' | 'serial' | 'bluetooth') => {
    setPairing(kind);
    setFeedback(null);
    try {
      const device =
        kind === 'usb'
          ? await pairWebUsbPrinter()
          : kind === 'serial'
            ? await pairWebSerialPrinter()
            : await pairWebBluetoothPrinter();
      const next = addPrinter({
        name: device.name,
        connection: device.connection,
        paperSize: device.paperSize,
        address: device.details,
        setAsDefault: printers.length === 0,
        source: device.source,
        vendorId: device.vendorId,
        productId: device.productId,
      });
      setPrinters(next);
      setFeedback({
        type: 'ok',
        text: `Paired and saved "${device.name}". It will now auto-detect on this browser.`,
      });
      await runScan();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const lower = msg.toLowerCase();
      if (
        lower.includes('no device selected') ||
        lower.includes('cancelled') ||
        lower.includes('canceled')
      ) {
        return;
      }
      setFeedback({ type: 'warn', text: msg });
    } finally {
      setPairing(null);
    }
  };

  const findMatchingSaved = (d: DiscoveredPrinter): SavedPrinter | undefined =>
    printers.find(
      (p) =>
        p.name.toLowerCase() === d.name.toLowerCase() &&
        p.connection === d.connection &&
        (d.vendorId === undefined || p.vendorId === d.vendorId) &&
        (d.productId === undefined || p.productId === d.productId),
    );

  const handleAdoptDiscovered = (d: DiscoveredPrinter, setDefault: boolean) => {
    const next = addPrinter({
      name: d.name,
      connection: d.connection,
      paperSize: d.paperSize,
      address: d.details,
      setAsDefault: setDefault,
      source: d.source,
      vendorId: d.vendorId,
      productId: d.productId,
    });
    setPrinters(next);
    setFeedback({
      type: 'ok',
      text: setDefault
        ? `"${d.name}" is now your default printer.`
        : `"${d.name}" added to saved printers.`,
    });
  };

  const handleManualAdd = () => {
    if (!manualName.trim()) {
      setFeedback({ type: 'err', text: 'Enter a name for the printer.' });
      return;
    }
    const next = addPrinter({
      name: manualName,
      connection: manualConn,
      paperSize: manualPaper,
      address: manualAddress,
      setAsDefault: printers.length === 0 || manualDefault,
      source: 'manual',
    });
    setPrinters(next);
    const addedName = manualName.trim();
    setManualName('');
    setManualAddress('');
    setManualDefault(false);
    setShowManualForm(false);
    setFeedback({ type: 'ok', text: `Saved printer "${addedName}".` });
  };

  const startEditPrinter = (p: SavedPrinter) => {
    setEditingId(p.id);
    setEditName(p.name);
    setEditConn(p.connection);
    setEditPaper(p.paperSize);
    setEditAddress(p.address);
    setFeedback(null);
  };

  const handleSaveEdit = (id: string) => {
    if (!editName.trim()) {
      setFeedback({ type: 'err', text: 'Printer name cannot be empty.' });
      return;
    }
    const next = updatePrinter(id, {
      name: editName,
      connection: editConn,
      paperSize: editPaper,
      address: editAddress,
    });
    setPrinters(next);
    setEditingId(null);
    setFeedback({ type: 'ok', text: `Updated printer "${editName.trim()}".` });
  };

  const handleRemovePrinter = (id: string, name: string) => {
    const next = removePrinter(id);
    setPrinters(next);
    // Sync prefs from storage because removePrinter clears dangling role assignments
    setPrefs(loadPrinterSettings());
    if (editingId === id) setEditingId(null);
    setFeedback({ type: 'ok', text: `Removed printer "${name}".` });
  };

  const handleDirectTestPrint = async (p: SavedPrinter) => {
    setTestingId(p.id);
    setFeedback(null);
    try {
      const bytes = buildEscPosTestBytes(storeName, prefs.openCashDrawer, prefs.autoCutPaper);
      const res = await sendRawEscPosToPrinter(p, bytes);
      setFeedback({ type: res.ok ? 'ok' : 'warn', text: res.message });
    } finally {
      setTestingId(null);
    }
  };

  const handleSystemTestPrint = async () => {
    setPrintingTestPage(true);
    setFeedback(null);
    const is58 = prefs.receiptWidth === '58mm';
    const pageCss = prefs.useAppPrinterManager && defaultPrinter?.paperSize === 'a4'
      ? '@page { size: A4 portrait; margin: 12mm; }'
      : `@page { size: ${is58 ? '58mm' : '80mm'} auto; margin: 3mm; }`;
    try {
      const res = await triggerSmoothPrint({
        containerEl: testSheetRef.current,
        pageCss,
        bodyClass: 'printing-test-sheet',
        onFinish: () => setPrintingTestPage(false),
      });
      if (!res.ok && res.error) {
        setFeedback({ type: 'err', text: res.error });
        setPrintingTestPage(false);
      } else {
        setFeedback({
          type: 'ok',
          text: 'Opened system print preview with a test slip.',
        });
      }
    } catch {
      setFeedback({ type: 'err', text: 'Could not open system print preview.' });
      setPrintingTestPage(false);
    }
  };

  const getRoleBadges = (printerId: string): string[] => {
    const tags: string[] = [];
    if (prefs.receiptPrinterId === printerId) tags.push('Receipts');
    if (prefs.a4PrinterId === printerId) tags.push('A4 Docs');
    if (prefs.labelPrinterId === printerId) tags.push('Labels');
    return tags;
  };

  const lastCheckedStr = report
    ? new Date(report.checkedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : null;

  return (
    <div className="space-y-3.5 text-xs">
      {/* Master Toggle: App Printer Manager vs System Print Dialog */}
      <div
        className={`border rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          prefs.useAppPrinterManager
            ? 'bg-white border-slate-200'
            : 'bg-blue-50/50 border-blue-200'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 font-display font-semibold text-slate-900">
            <Printer className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Use App Printer Manager &amp; Setup</span>
            {savedPrefsFlash && (
              <span className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
                <Check className="w-3 h-3" />
                <span>Saved</span>
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 max-w-2xl">
            {prefs.useAppPrinterManager
              ? 'Enabled: Shows the Printer button on printables, auto-scans hardware/OS printers, and lets you route receipts, A4 documents, and barcode labels.'
              : 'Off (System Print Mode): Hides printer setup buttons on all printables and pushes every Print action straight to your device print preview dialog.'}
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 shrink-0 cursor-pointer select-none">
          <span className="text-[11px] font-medium text-slate-700">
            {prefs.useAppPrinterManager ? 'On' : 'Off (System Print)'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={prefs.useAppPrinterManager}
            onClick={() => {
              const nextOn = !prefs.useAppPrinterManager;
              patchPrefs({ useAppPrinterManager: nextOn });
              setFeedback({
                type: 'ok',
                text: nextOn
                  ? 'App Printer Manager enabled. Printer setup buttons are now visible on printables.'
                  : 'System Print Mode enabled. Clicking Print now goes straight to your system print preview.',
              });
            }}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors cursor-pointer ${
              prefs.useAppPrinterManager ? 'bg-blue-600' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                prefs.useAppPrinterManager ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </label>
      </div>

      {/* Feedback banner */}
      {feedback && (
        <div
          className={`px-3 py-2 rounded-lg border text-[11px] flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : feedback.type === 'warn'
                ? 'bg-amber-50 border-amber-200 text-amber-800'
                : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {feedback.type === 'ok' ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss message"
            className="p-0.5 hover:opacity-70 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* System Print Mode Compact Card */}
      {!prefs.useAppPrinterManager ? (
        <div className="border border-slate-200 rounded-lg bg-white p-4 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            <div className="font-display font-semibold text-slate-900">
              Direct System Print Preview Active
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Every <strong>Print / Save PDF</strong> and <strong>Print Labels</strong> button waits
              for images to load, applies exact page dimensions, and opens your browser/OS print
              preview directly so you can pick any system printer or <strong>Save as PDF</strong>.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2 shrink-0">
            <div>
              <label className="block text-[10px] font-medium text-slate-500 mb-1">
                Thermal Receipt Width
              </label>
              <select
                value={prefs.receiptWidth}
                onChange={(e) =>
                  patchPrefs({ receiptWidth: e.target.value === '58mm' ? '58mm' : '80mm' })
                }
                className="h-8 px-2.5 bg-white border border-slate-200 rounded text-xs"
              >
                <option value="80mm">80mm Standard Roll</option>
                <option value="58mm">58mm Compact Roll</option>
              </select>
            </div>
            <button
              type="button"
              disabled={printingTestPage}
              onClick={() => void handleSystemTestPrint()}
              className="h-8 px-3 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              {printingTestPage ? (
                <GearSpinner className="w-3.5 h-3.5" />
              ) : (
                <Printer className="w-3.5 h-3.5" />
              )}
              <span>{printingTestPage ? 'Printing...' : 'Test Print Preview'}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Compact Live Overview Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
            <div className="border border-slate-200 rounded-lg bg-white px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">Default Printer</div>
              <div className="font-semibold text-slate-900 truncate mt-0.5">
                {defaultPrinter ? defaultPrinter.name : 'System Dialog'}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg bg-white px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">Saved Profiles</div>
              <div className="font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {printers.length}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg bg-white px-3 py-2">
              <div className="text-[10px] uppercase tracking-wide text-slate-500">Auto-Detected</div>
              <div className="font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {report ? report.printers.length : scanning ? '...' : 0}
                {lastCheckedStr && (
                  <span className="ml-1.5 font-sans font-normal text-[10px] text-slate-400">
                    {lastCheckedStr}
                  </span>
                )}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg bg-white px-3 py-2 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wide text-slate-500">Thermal Roll</div>
                <div className="font-semibold text-slate-900 mt-0.5">{prefs.receiptWidth}</div>
              </div>
              <button
                type="button"
                disabled={printingTestPage}
                onClick={() => void handleSystemTestPrint()}
                className="h-7 px-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-50 text-slate-700 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                title="Open system print preview with a sample test slip"
              >
                {printingTestPage ? (
                  <GearSpinner className="w-3 h-3 text-blue-600" />
                ) : (
                  <Printer className="w-3 h-3 text-slate-500" />
                )}
                <span>{printingTestPage ? 'Printing...' : 'Test'}</span>
              </button>
            </div>
          </div>

          {/* 1. Automatic Printer Discovery */}
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="font-display font-semibold text-slate-900 flex items-center gap-1.5">
                  <Wifi className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>Automatic Printer Discovery</span>
                </div>
                <div className="text-[11px] text-slate-500">
                  Checks authorized WebUSB, Web Serial, Web Bluetooth, host OS spooler, and optional local print bridge.
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void runScan()}
                  className="h-7 px-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white rounded text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {scanning ? (
                    <GearSpinner className="w-3 h-3" />
                  ) : (
                    <RefreshCw className="w-3 h-3" />
                  )}
                  <span>{scanning ? 'Scanning...' : 'Scan All'}</span>
                </button>
                <button
                  type="button"
                  disabled={pairing !== null || !support.webusb}
                  onClick={() => void handlePair('usb')}
                  title={
                    support.webusb
                      ? 'Authorize a USB printer via browser WebUSB picker'
                      : 'WebUSB requires Chrome or Edge over HTTPS'
                  }
                  className="h-7 px-2 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-700 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  {pairing === 'usb' ? (
                    <GearSpinner className="w-3 h-3 text-blue-600" />
                  ) : (
                    <Usb className="w-3 h-3 text-blue-600" />
                  )}
                  <span>{pairing === 'usb' ? 'Pairing...' : 'Pair USB'}</span>
                </button>
                <button
                  type="button"
                  disabled={pairing !== null || !support.webserial}
                  onClick={() => void handlePair('serial')}
                  title={
                    support.webserial
                      ? 'Authorize a USB-Serial / COM printer via Web Serial'
                      : 'Web Serial requires desktop Chrome or Edge over HTTPS'
                  }
                  className="h-7 px-2 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-700 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  {pairing === 'serial' ? (
                    <GearSpinner className="w-3 h-3 text-emerald-600" />
                  ) : (
                    <Cable className="w-3 h-3 text-emerald-600" />
                  )}
                  <span>{pairing === 'serial' ? 'Pairing...' : 'Pair Serial'}</span>
                </button>
                <button
                  type="button"
                  disabled={pairing !== null || !support.webbluetooth}
                  onClick={() => void handlePair('bluetooth')}
                  title={
                    support.webbluetooth
                      ? 'Search and pair a nearby BLE thermal printer'
                      : 'Web Bluetooth requires Chrome on Android/Desktop/macOS'
                  }
                  className="h-7 px-2 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-700 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  {pairing === 'bluetooth' ? (
                    <GearSpinner className="w-3 h-3 text-indigo-600" />
                  ) : (
                    <Bluetooth className="w-3 h-3 text-indigo-600" />
                  )}
                  <span>{pairing === 'bluetooth' ? 'Pairing...' : 'Pair BLE'}</span>
                </button>
              </div>
            </div>

            <div className="p-3.5 space-y-3">
              {/* Channel statuses */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {SOURCE_ORDER.map((src) => {
                  const ch = report?.channels[src];
                  const badgeColor =
                    !ch || ch.state === 'offline' || ch.state === 'unsupported'
                      ? 'bg-slate-100 text-slate-600'
                      : ch.state === 'ready'
                        ? 'bg-emerald-100 text-emerald-700'
                        : ch.state === 'error'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-blue-50 text-blue-700';
                  return (
                    <div
                      key={src}
                      className="border border-slate-200 rounded-md p-2.5 bg-slate-50/40"
                    >
                      <div className="flex items-center justify-between gap-1.5 mb-1">
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-800 text-[11px] min-w-0 truncate">
                          <SourceIcon source={src} className="w-3 h-3 text-slate-500 shrink-0" />
                          <span className="truncate">{SOURCE_LABELS[src]}</span>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${badgeColor}`}
                        >
                          {!ch
                            ? scanning
                              ? 'Scanning'
                              : 'Idle'
                            : ch.state === 'ready'
                              ? `${ch.count} found`
                              : ch.state === 'empty'
                                ? '0 paired'
                                : ch.state === 'offline'
                                  ? 'Not running'
                                  : ch.state === 'unsupported'
                                    ? 'Unavailable'
                                    : 'Blocked'}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500 leading-snug">
                        {ch ? ch.message : 'Waiting for scan...'}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Detected printers */}
              {report && report.printers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-800">
                    Detected Printers ({report.printers.length})
                  </div>
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {report.printers.map((d) => {
                      const matched = findMatchingSaved(d);
                      const isActiveDefault = Boolean(matched?.isDefault);
                      return (
                        <div
                          key={d.id}
                          className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 bg-white"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <SourceIcon
                                source={d.source}
                                className="w-3.5 h-3.5 text-blue-600 shrink-0"
                              />
                              <span className="font-medium text-slate-900 truncate">{d.name}</span>
                              {d.isDefault && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
                                  OS Default
                                </span>
                              )}
                              {isActiveDefault && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-semibold">
                                  Active Default
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-500 font-mono truncate">
                              {SOURCE_LABELS[d.source]} · {d.details} · {d.status}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {!matched && (
                              <button
                                type="button"
                                onClick={() => handleAdoptDiscovered(d, false)}
                                className="h-6 px-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded text-[11px] font-medium cursor-pointer"
                              >
                                Add
                              </button>
                            )}
                            {!isActiveDefault && (
                              <button
                                type="button"
                                onClick={() => handleAdoptDiscovered(d, true)}
                                className="h-6 px-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-medium cursor-pointer"
                              >
                                {matched ? 'Set Default' : 'Use as Default'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 2. Saved Printers & Per-Document Routing */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-7 border border-slate-200 rounded-lg bg-white overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-display font-semibold text-slate-900">
                    Saved Printers ({printers.length})
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Saved per workstation so each counter keeps its own hardware setup.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowManualForm((v) => !v);
                    setManualDefault(printers.length === 0);
                  }}
                  className="h-7 px-2.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3 h-3" />
                  <span>{showManualForm ? 'Close' : 'Add Manually'}</span>
                </button>
              </div>

              <div className="p-3.5 space-y-2.5">
                {showManualForm && (
                  <div
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        e.stopPropagation();
                        handleManualAdd();
                      }
                    }}
                    className="p-3 rounded-lg border border-slate-200 bg-slate-50/70 space-y-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-600 mb-0.5">
                          Printer Name *
                        </label>
                        <input
                          type="text"
                          value={manualName}
                          onChange={(e) => {
                            setManualName(e.target.value);
                            if (feedback?.type === 'err') setFeedback(null);
                          }}
                          placeholder="e.g. Counter Epson TM-T20III"
                          className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-600 mb-0.5">
                          Connection
                        </label>
                        <select
                          value={manualConn}
                          onChange={(e) => setManualConn(e.target.value as PrinterConnection)}
                          className="w-full h-8 px-2 bg-white border border-slate-200 rounded text-xs"
                        >
                          {(Object.keys(CONNECTION_LABELS) as PrinterConnection[]).map((c) => (
                            <option key={c} value={c}>
                              {CONNECTION_LABELS[c]}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-600 mb-0.5">
                          Paper Format
                        </label>
                        <select
                          value={manualPaper}
                          onChange={(e) => setManualPaper(e.target.value as PrinterPaperSize)}
                          className="w-full h-8 px-2 bg-white border border-slate-200 rounded text-xs"
                        >
                          {(Object.keys(PAPER_LABELS) as PrinterPaperSize[]).map((s) => (
                            <option key={s} value={s}>
                              {PAPER_LABELS[s]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-600 mb-0.5">
                          IP / Port / Note (optional)
                        </label>
                        <input
                          type="text"
                          value={manualAddress}
                          onChange={(e) => setManualAddress(e.target.value)}
                          placeholder="e.g. 192.168.1.50:9100"
                          className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded font-mono text-[11px]"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={printers.length === 0 || manualDefault}
                          disabled={printers.length === 0}
                          onChange={(e) => setManualDefault(e.target.checked)}
                        />
                        <span>Set as default printer</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setShowManualForm(false)}
                          className="h-7 px-2.5 border border-slate-200 bg-white text-slate-600 rounded text-[11px] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleManualAdd}
                          className="h-7 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-medium cursor-pointer"
                        >
                          Save Printer
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {printers.length === 0 ? (
                  <div className="p-4 text-center text-[11px] text-slate-500 border border-dashed border-slate-200 rounded-lg">
                    No printers saved yet. Use <strong>Pair USB / Serial / BLE</strong> above,
                    select a detected printer, or click <strong>Add Manually</strong>.
                  </div>
                ) : (
                  <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                    {printers.map((p) => {
                      const roles = getRoleBadges(p.id);
                      const isEditing = editingId === p.id;
                      if (isEditing) {
                        return (
                          <div
                            key={p.id}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                handleSaveEdit(p.id);
                              } else if (e.key === 'Escape') {
                                setEditingId(null);
                              }
                            }}
                            className="p-3 bg-blue-50/30 space-y-2"
                          >
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] text-slate-600 mb-0.5">
                                  Printer Name *
                                </label>
                                <input
                                  type="text"
                                  value={editName}
                                  onChange={(e) => setEditName(e.target.value)}
                                  className="w-full h-7 px-2 bg-white border border-slate-200 rounded text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-600 mb-0.5">
                                  Connection
                                </label>
                                <select
                                  value={editConn}
                                  onChange={(e) =>
                                    setEditConn(e.target.value as PrinterConnection)
                                  }
                                  className="w-full h-7 px-2 bg-white border border-slate-200 rounded text-xs"
                                >
                                  {(Object.keys(CONNECTION_LABELS) as PrinterConnection[]).map(
                                    (c) => (
                                      <option key={c} value={c}>
                                        {CONNECTION_LABELS[c]}
                                      </option>
                                    ),
                                  )}
                                </select>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] text-slate-600 mb-0.5">
                                  Paper Format
                                </label>
                                <select
                                  value={editPaper}
                                  onChange={(e) =>
                                    setEditPaper(e.target.value as PrinterPaperSize)
                                  }
                                  className="w-full h-7 px-2 bg-white border border-slate-200 rounded text-xs"
                                >
                                  {(Object.keys(PAPER_LABELS) as PrinterPaperSize[]).map((s) => (
                                    <option key={s} value={s}>
                                      {PAPER_LABELS[s]}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-600 mb-0.5">
                                  IP / Port / Note
                                </label>
                                <input
                                  type="text"
                                  value={editAddress}
                                  onChange={(e) => setEditAddress(e.target.value)}
                                  className="w-full h-7 px-2 bg-white border border-slate-200 rounded font-mono text-[11px]"
                                />
                              </div>
                            </div>
                            <div className="flex justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="h-6 px-2 border border-slate-200 bg-white text-slate-600 rounded text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveEdit(p.id)}
                                className="h-6 px-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-medium cursor-pointer"
                              >
                                Save
                              </button>
                            </div>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={p.id}
                          className={`px-3 py-2 flex flex-wrap items-center justify-between gap-2 ${
                            p.isDefault ? 'bg-blue-50/40' : 'bg-white'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Printer className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                              <span className="font-medium text-slate-900 truncate">{p.name}</span>
                              {p.isDefault && (
                                <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-semibold">
                                  Default
                                </span>
                              )}
                              {roles.map((r) => (
                                <span
                                  key={r}
                                  className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium"
                                >
                                  {r}
                                </span>
                              ))}
                            </div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {CONNECTION_LABELS[p.connection]} · {PAPER_LABELS[p.paperSize]}
                              {p.address ? ` · ${p.address}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {(p.connection === 'usb' || p.connection === 'serial') && (
                              <button
                                type="button"
                                disabled={testingId === p.id}
                                onClick={() => void handleDirectTestPrint(p)}
                                className="h-6 px-2 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {testingId === p.id && <GearSpinner className="w-3 h-3" />}
                                <span>{testingId === p.id ? 'Printing...' : 'Test ESC/POS'}</span>
                              </button>
                            )}
                            {!p.isDefault && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPrinters(setDefaultPrinter(p.id));
                                  setFeedback({
                                    type: 'ok',
                                    text: `"${p.name}" is now your default printer.`,
                                  });
                                }}
                                className="h-6 px-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded text-[11px] cursor-pointer"
                              >
                                Set Default
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEditPrinter(p)}
                              aria-label={`Edit ${p.name}`}
                              className="h-6 w-6 border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 rounded inline-flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemovePrinter(p.id, p.name)}
                              aria-label={`Remove ${p.name}`}
                              className="h-6 w-6 border border-slate-200 bg-white hover:bg-red-50 hover:text-red-700 text-slate-400 rounded inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 3. Print Engine, Role Routing & Preferences */}
            <div className="lg:col-span-5 border border-slate-200 rounded-lg bg-white overflow-hidden">
              <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="font-display font-semibold text-slate-900">
                  Routing &amp; Print Settings
                </div>
                {savedPrefsFlash && (
                  <span className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
                    <Check className="w-3 h-3" />
                    <span>Saved</span>
                  </span>
                )}
              </div>

              <div className="p-3.5 space-y-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                    Print Engine Mode
                  </label>
                  <select
                    value={prefs.engine}
                    onChange={(e) => patchPrefs({ engine: e.target.value as PrintEngineMode })}
                    className="w-full h-8 px-2 bg-white border border-slate-200 rounded text-xs"
                  >
                    {(Object.keys(ENGINE_LABELS) as PrintEngineMode[]).map((mode) => (
                      <option key={mode} value={mode}>
                        {ENGINE_LABELS[mode]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      Thermal Width
                    </label>
                    <select
                      value={prefs.receiptWidth}
                      onChange={(e) =>
                        patchPrefs({ receiptWidth: e.target.value === '58mm' ? '58mm' : '80mm' })
                      }
                      className="w-full h-8 px-2 bg-white border border-slate-200 rounded text-xs"
                    >
                      <option value="80mm">80mm Standard</option>
                      <option value="58mm">58mm Compact</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-700 mb-0.5">
                      Default Copies
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={prefs.defaultCopies}
                      onChange={(e) =>
                        patchPrefs({
                          defaultCopies: Math.max(1, Math.min(5, Number(e.target.value) || 1)),
                        })
                      }
                      className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded font-mono text-xs"
                    />
                  </div>
                </div>

                {/* Per-document role routing */}
                <div className="pt-1.5 border-t border-slate-100 space-y-1.5">
                  <div className="text-[11px] font-semibold text-slate-800">
                    Assign Printer by Document Type
                  </div>
                  {(
                    [
                      { key: 'receiptPrinterId', label: 'Receipts & Z-Reports' },
                      { key: 'a4PrinterId', label: 'A4 Invoices, Quotes & Reports' },
                      { key: 'labelPrinterId', label: 'Barcode Sticker Labels' },
                    ] as const
                  ).map((role) => (
                    <div key={role.key} className="grid grid-cols-12 items-center gap-2">
                      <span className="col-span-6 text-[11px] text-slate-600 truncate">
                        {role.label}
                      </span>
                      <select
                        value={prefs[role.key] ?? ''}
                        onChange={(e) => patchPrefs({ [role.key]: e.target.value || null })}
                        className="col-span-6 h-7 px-1.5 bg-white border border-slate-200 rounded text-[11px]"
                      >
                        <option value="">Use Default Printer</option>
                        {printers.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>

                {/* Local print bridge endpoint */}
                <div className="pt-1.5 border-t border-slate-100 space-y-1">
                  <label className="block text-[11px] font-medium text-slate-700">
                    Local Print Bridge URL (optional)
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={bridgeDraft}
                      onChange={(e) => setBridgeDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          e.stopPropagation();
                          void handleSaveAndTestBridge();
                        }
                      }}
                      onBlur={() => {
                        if (bridgeDraft.trim() !== prefs.bridgeUrl) {
                          patchPrefs({ bridgeUrl: bridgeDraft.trim() });
                        }
                      }}
                      placeholder="http://localhost:8182/printers"
                      className="flex-1 min-w-0 h-7 px-2 bg-white border border-slate-200 rounded font-mono text-[10px]"
                    />
                    <button
                      type="button"
                      disabled={testingBridge}
                      onClick={() => void handleSaveAndTestBridge()}
                      className="h-7 px-2.5 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {testingBridge && <GearSpinner className="w-3 h-3 text-blue-600" />}
                      <span>{testingBridge ? 'Checking...' : 'Test'}</span>
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    For silent OS printer listing from a local agent (e.g. Node/Go spooler helper or QZ Tray bridge).
                  </p>
                </div>

                {/* Checkboxes */}
                <div className="pt-1.5 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-700">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefs.autoPromptWhenEmpty}
                      onChange={(e) => patchPrefs({ autoPromptWhenEmpty: e.target.checked })}
                    />
                    <span>Prompt setup if no printer is saved yet</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefs.autoCutPaper}
                      onChange={(e) => patchPrefs({ autoCutPaper: e.target.checked })}
                    />
                    <span>Auto-cut paper on direct ESC/POS thermal print</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={prefs.openCashDrawer}
                      onChange={(e) => patchPrefs({ openCashDrawer: e.target.checked })}
                    />
                    <span>Send cash drawer kick pulse (ESC p 0) on direct print</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* 4. Collapsible Best-Practice Setup Guide */}
          <div className="border border-slate-200 rounded-lg bg-slate-50/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-slate-100/70"
            >
              <span className="flex items-center gap-1.5 font-display font-semibold text-slate-900">
                <Cpu className="w-3.5 h-3.5 text-blue-600" />
                <span>Best-Practice Setup Guide (Modern Web POS Printing)</span>
              </span>
              {showGuide ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>
            {showGuide && (
              <div className="px-3.5 pb-3.5 grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px] text-slate-600 leading-relaxed">
                <div className="bg-white border border-slate-200 rounded-md p-2.5">
                  <div className="font-semibold text-slate-800 mb-0.5">
                    1. Zero-Install (WebUSB / Serial)
                  </div>
                  <p>
                    Pair your USB or COM thermal printer once in Chrome/Edge — after that, it
                    auto-detects every time and accepts raw ESC/POS bytes without a dialog. On
                    Windows, if the OS driver locks USB access, use WinUSB (Zadig) or option 2.
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-2.5">
                  <div className="font-semibold text-slate-800 mb-0.5">
                    2. Auto-List All OS Printers (Agent)
                  </div>
                  <p>
                    Browsers block silent reading of system printers for security. For full
                    automatic OS queue discovery and silent routing, run a local agent (e.g.{' '}
                    <strong>QZ Tray</strong>, a localhost bridge, or <strong>PrintNode</strong> for
                    multi-branch cloud printing).
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-md p-2.5">
                  <div className="font-semibold text-slate-800 mb-0.5">
                    3. Instant Default Counter (Kiosk)
                  </div>
                  <p>
                    On a dedicated POS PC using system print mode, launch Chrome with{' '}
                    <span className="font-mono text-[10px] bg-slate-100 px-1 rounded">
                      --kiosk-printing
                    </span>{' '}
                    to skip print preview and send jobs straight to the OS default printer.
                  </p>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {/* Hidden on screen, isolated when running System Test Print Preview */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div
            data-test-print-portal="true"
            className="hidden print:block bg-white text-slate-900 p-4 font-mono text-xs"
          >
            <div ref={testSheetRef} className="max-w-[280px] mx-auto text-center space-y-1.5">
              <div className="font-bold text-sm">{storeName || 'Store Printer Test'}</div>
              <div className="border-y border-dashed border-slate-400 py-1.5 my-1.5">
                <div className="font-semibold">PRINTER TEST SLIP</div>
                <div className="text-[10px]">{new Date().toLocaleString()}</div>
              </div>
              <div className="text-[11px]">
                Mode: {prefs.useAppPrinterManager ? 'App Printer Manager' : 'System Print Preview'}
              </div>
              <div className="text-[11px]">
                Thermal Width: {prefs.receiptWidth}
              </div>
              {defaultPrinter && (
                <div className="text-[11px]">Profile: {defaultPrinter.name}</div>
              )}
              <div className="pt-2 text-[10px] text-slate-600">
                If you can read this clearly, your printer setup is working smoothly.
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
