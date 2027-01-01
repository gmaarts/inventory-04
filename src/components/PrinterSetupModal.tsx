import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bluetooth,
  Cable,
  Check,
  CheckCircle2,
  Download,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import { GearSpinner } from './GearSpinner';
import {
  addPrinter,
  CONNECTION_LABELS,
  discoverAllPrinters,
  getHardwareApiSupport,
  pairWebBluetoothPrinter,
  pairWebSerialPrinter,
  pairWebUsbPrinter,
  PAPER_LABELS,
  removePrinter,
  runPrintPreflight,
  setDefaultPrinter,
  SOURCE_LABELS,
  type DiscoveredPrinter,
  type PrinterConnection,
  type PrinterDiscoveryReport,
  type PrinterPaperSize,
  type PrintPreflightResult,
  type SavedPrinter,
} from '../lib/printers';

interface PrinterSetupModalProps {
  printers: SavedPrinter[];
  onPrintersChange: (next: SavedPrinter[]) => void;
  recommendedPaper?: PrinterPaperSize;
  printableContainer: () => HTMLElement | null;
  promptMode?: boolean;
  hasDirectPdf?: boolean;
  onPrintNow: () => void;
  onSavePdfNow?: () => void;
  onClose: () => void;
}

export function PrinterSetupModal({
  printers,
  onPrintersChange,
  recommendedPaper = '80mm',
  printableContainer,
  promptMode = false,
  hasDirectPdf = false,
  onPrintNow,
  onSavePdfNow,
  onClose,
}: PrinterSetupModalProps) {
  const [name, setName] = useState(
    recommendedPaper === '80mm'
      ? 'Counter 80mm Thermal'
      : recommendedPaper === '58mm'
        ? 'Compact 58mm Thermal'
        : recommendedPaper === 'label_roll'
          ? 'Barcode Label Printer'
          : 'Office A4 Printer',
  );
  const [connection, setConnection] = useState<PrinterConnection>('system');
  const [paperSize, setPaperSize] = useState<PrinterPaperSize>(recommendedPaper);
  const [address, setAddress] = useState('');
  const [showAddForm, setShowAddForm] = useState(printers.length === 0);
  const [saving, setSaving] = useState(false);
  const [checking, setChecking] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [pairing, setPairing] = useState<'usb' | 'serial' | 'bluetooth' | null>(null);
  const [discovery, setDiscovery] = useState<PrinterDiscoveryReport | null>(null);
  const [checkResult, setCheckResult] = useState<PrintPreflightResult | null>(null);
  const [formError, setFormError] = useState('');
  const [infoNotice, setInfoNotice] = useState('');

  const support = getHardwareApiSupport();

  const runScan = useCallback(async () => {
    setScanning(true);
    try {
      const res = await discoverAllPrinters({ includeSystemApi: true });
      setDiscovery(res);
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    void runScan();
  }, [runScan]);

  const handlePair = async (kind: 'usb' | 'serial' | 'bluetooth') => {
    setPairing(kind);
    setFormError('');
    setInfoNotice('');
    try {
      const d =
        kind === 'usb'
          ? await pairWebUsbPrinter()
          : kind === 'serial'
            ? await pairWebSerialPrinter()
            : await pairWebBluetoothPrinter();
      const next = addPrinter({
        name: d.name,
        connection: d.connection,
        paperSize: recommendedPaper,
        address: d.details,
        setAsDefault: true,
        source: d.source,
        vendorId: d.vendorId,
        productId: d.productId,
      });
      onPrintersChange(next);
      setShowAddForm(false);
      setInfoNotice(`Paired and selected "${d.name}".`);
      await runScan();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.toLowerCase().includes('no device selected') ||
        msg.toLowerCase().includes('cancelled') ||
        msg.toLowerCase().includes('canceled')
      ) {
        return;
      }
      setFormError(msg);
    } finally {
      setPairing(null);
    }
  };

  const handleAdoptDiscovered = (d: DiscoveredPrinter) => {
    const next = addPrinter({
      name: d.name,
      connection: d.connection,
      paperSize: d.paperSize || recommendedPaper,
      address: d.details,
      setAsDefault: true,
      source: d.source,
      vendorId: d.vendorId,
      productId: d.productId,
    });
    onPrintersChange(next);
    setShowAddForm(false);
    setInfoNotice(`Selected "${d.name}" as default.`);
    if (promptMode) {
      onClose();
      onPrintNow();
    }
  };

  const handleRunCheck = async () => {
    setChecking(true);
    setCheckResult(null);
    try {
      const res = await runPrintPreflight(printableContainer());
      setCheckResult(res);
    } finally {
      setChecking(false);
    }
  };

  const handleAddPrinter = (e: React.FormEvent, printAfter = false) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Enter a name for this printer.');
      return;
    }
    setSaving(true);
    setFormError('');
    try {
      const next = addPrinter({
        name,
        connection,
        paperSize,
        address,
        setAsDefault: true,
        source: 'manual',
      });
      onPrintersChange(next);
      setAddress('');
      setShowAddForm(false);
      if (printAfter) {
        onClose();
        onPrintNow();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/60 z-[80] flex items-center justify-center p-3 print:hidden"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Printer className="w-4 h-4 text-blue-600 shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm font-display font-semibold text-slate-900 truncate">
                {printers.length === 0 ? 'Detect or Add a Printer' : 'Printer Setup & Auto-Detect'}
              </h3>
              <p className="text-[11px] text-slate-500 truncate">
                {promptMode && printers.length === 0
                  ? 'Scan for USB/Serial/Bluetooth/OS printers, add one manually, or print / save PDF now.'
                  : 'Switch printers, pair hardware, and verify document readiness.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close printer setup"
            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-3 text-xs">
          {/* Auto-Discovery Bar */}
          <div className="border border-slate-200 rounded-lg p-3 bg-slate-50/70 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="font-semibold text-slate-800">
                Auto-Detected System &amp; Hardware Printers
              </span>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void runScan()}
                  className="h-6 px-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  {scanning ? <GearSpinner className="w-3 h-3" /> : <RefreshCw className="w-3 h-3" />}
                  <span>{scanning ? 'Scanning...' : 'Scan'}</span>
                </button>
                <button
                  type="button"
                  disabled={pairing !== null || !support.webusb}
                  onClick={() => void handlePair('usb')}
                  className="h-6 px-2 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-700 rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  title="Pair USB printer via WebUSB"
                >
                  {pairing === 'usb' ? <GearSpinner className="w-3 h-3" /> : <Usb className="w-3 h-3 text-blue-600" />}
                  <span>USB</span>
                </button>
                <button
                  type="button"
                  disabled={pairing !== null || !support.webserial}
                  onClick={() => void handlePair('serial')}
                  className="h-6 px-2 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-700 rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  title="Pair Serial/COM printer via Web Serial"
                >
                  {pairing === 'serial' ? <GearSpinner className="w-3 h-3" /> : <Cable className="w-3 h-3 text-emerald-600" />}
                  <span>Serial</span>
                </button>
                <button
                  type="button"
                  disabled={pairing !== null || !support.webbluetooth}
                  onClick={() => void handlePair('bluetooth')}
                  className="h-6 px-2 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-45 text-slate-700 rounded text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  title="Pair Bluetooth thermal printer"
                >
                  {pairing === 'bluetooth' ? (
                    <GearSpinner className="w-3 h-3" />
                  ) : (
                    <Bluetooth className="w-3 h-3 text-indigo-600" />
                  )}
                  <span>BLE</span>
                </button>
              </div>
            </div>

            {discovery && discovery.printers.length > 0 ? (
              <div className="bg-white border border-slate-200 rounded divide-y divide-slate-100">
                {discovery.printers.map((d) => (
                  <div key={d.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-900 truncate">{d.name}</div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {SOURCE_LABELS[d.source]} · {d.details}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAdoptDiscovered(d)}
                      className="h-6 px-2 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-medium shrink-0 cursor-pointer"
                    >
                      {promptMode ? 'Use & Print' : 'Use'}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[11px] text-slate-500">
                {scanning
                  ? 'Scanning authorized USB/Serial/Bluetooth devices, host OS spooler, and local bridge...'
                  : 'No printers auto-detected yet. Click USB / Serial / BLE to pair directly, install a local print bridge (see Settings → Printers & Hardware), or add a profile below.'}
              </p>
            )}
          </div>

          {infoNotice && (
            <div className="px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50 text-[11px] text-emerald-800 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{infoNotice}</span>
            </div>
          )}

          {/* Saved Printers List */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-800">
                Saved Printers ({printers.length})
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={checking}
                  onClick={handleRunCheck}
                  className="h-6 px-2 border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-700 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  {checking ? (
                    <GearSpinner className="w-3 h-3" />
                  ) : (
                    <ShieldCheck className="w-3 h-3 text-emerald-600" />
                  )}
                  <span>{checking ? 'Checking...' : 'Check Ready'}</span>
                </button>
                {!showAddForm && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddForm(true);
                      setFormError('');
                    }}
                    className="h-6 px-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Manual</span>
                  </button>
                )}
              </div>
            </div>

            {printers.length > 0 && (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-100">
                {printers.map((p) => (
                  <div
                    key={p.id}
                    className={`px-3 py-2 flex items-center justify-between gap-2 ${
                      p.isDefault ? 'bg-blue-50/40' : 'bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-slate-900 truncate">{p.name}</span>
                        {p.isDefault && (
                          <span className="px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 text-[10px] font-semibold shrink-0">
                            Default
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {CONNECTION_LABELS[p.connection]} · {PAPER_LABELS[p.paperSize]}
                        {p.address ? ` · ${p.address}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!p.isDefault && (
                        <button
                          type="button"
                          onClick={() => onPrintersChange(setDefaultPrinter(p.id))}
                          className="h-6 px-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded text-[11px] cursor-pointer"
                        >
                          Use
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onPrintersChange(removePrinter(p.id))}
                        aria-label={`Remove ${p.name}`}
                        className="h-6 w-6 border border-slate-200 bg-white hover:bg-red-50 hover:text-red-700 text-slate-400 rounded inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Pre-flight Check Result */}
          {checkResult && (
            <div
              className={`px-3 py-2 rounded-lg border text-[11px] space-y-1 ${
                !checkResult.ok
                  ? 'bg-red-50 border-red-200 text-red-800'
                  : checkResult.warnings.length > 0
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              <div className="flex items-center gap-1.5 font-medium">
                {checkResult.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>
                  {checkResult.ok
                    ? `Ready to print (${checkResult.imagesReady}/${checkResult.imageCount} images loaded)`
                    : checkResult.error}
                </span>
              </div>
              {checkResult.warnings.map((w, i) => (
                <div key={i} className="pl-5 opacity-90">
                  {w}
                </div>
              ))}
            </div>
          )}

          {/* Add Printer Form */}
          {showAddForm && (
            <form
              onSubmit={(e) => handleAddPrinter(e, promptMode)}
              className="border border-slate-200 rounded-lg p-3 bg-slate-50/60 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">Add Printer Profile</span>
                {printers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowAddForm(false)}
                    className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Hide
                  </button>
                )}
              </div>

              {formError && (
                <div className="px-2 py-1 rounded bg-red-50 border border-red-200 text-[11px] text-red-700">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">Printer Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Epson TM-T20III Counter"
                  className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Connection</label>
                  <select
                    value={connection}
                    onChange={(e) => setConnection(e.target.value as PrinterConnection)}
                    className="w-full h-8 px-2 bg-white border border-slate-200 rounded"
                  >
                    {(Object.keys(CONNECTION_LABELS) as PrinterConnection[]).map((c) => (
                      <option key={c} value={c}>
                        {CONNECTION_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-600 mb-0.5">Default Paper</label>
                  <select
                    value={paperSize}
                    onChange={(e) => setPaperSize(e.target.value as PrinterPaperSize)}
                    className="w-full h-8 px-2 bg-white border border-slate-200 rounded"
                  >
                    {(Object.keys(PAPER_LABELS) as PrinterPaperSize[]).map((s) => (
                      <option key={s} value={s}>
                        {PAPER_LABELS[s]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">
                  IP / Port or Location Note (optional)
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="e.g. 192.168.1.50:9100 or Front Desk USB"
                  className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded font-mono text-[11px]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
                <button
                  type="submit"
                  disabled={saving}
                  className="h-8 px-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {saving ? <GearSpinner className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                  <span>
                    {saving ? 'Saving...' : promptMode ? 'Save Printer & Print' : 'Save Printer'}
                  </span>
                </button>
              </div>
            </form>
          )}

          {formError && !showAddForm && (
            <div className="px-3 py-1.5 rounded bg-amber-50 border border-amber-200 text-[11px] text-amber-800">
              {formError}
            </div>
          )}

          {/* Browser / OS note */}
          <div className="px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 leading-relaxed">
            For advanced routing, cash drawer pulse, local print bridge URL, and ESC/POS test prints,
            open <strong>Settings → Printers &amp; Hardware</strong>.
          </div>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 rounded text-xs font-medium cursor-pointer"
          >
            Close
          </button>
          <div className="flex items-center gap-2">
            {hasDirectPdf && onSavePdfNow && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSavePdfNow();
                }}
                className="h-8 px-3 border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-blue-600" />
                <span>Save PDF</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onPrintNow();
              }}
              className="h-8 px-3.5 bg-slate-900 hover:bg-slate-800 text-white rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print / Save PDF Now</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
