import { authFetch } from './firebase';

export type PrinterConnection = 'system' | 'usb' | 'serial' | 'network' | 'bluetooth' | 'pdf_only';
export type PrinterPaperSize = '80mm' | '58mm' | 'a4' | 'letter' | 'label_roll';
export type PrinterRole = 'receipt' | 'a4' | 'label';
export type PrintEngineMode = 'browser' | 'direct_raw' | 'bridge';
export type PrinterDiscoverySource =
  | 'webusb'
  | 'webserial'
  | 'webbluetooth'
  | 'system_os'
  | 'local_bridge';

export interface SavedPrinter {
  id: string;
  name: string;
  connection: PrinterConnection;
  paperSize: PrinterPaperSize;
  address: string;
  isDefault: boolean;
  createdAt: string;
  source?: PrinterDiscoverySource | 'manual';
  vendorId?: number;
  productId?: number;
}

export interface PrinterSettings {
  useAppPrinterManager: boolean;
  engine: PrintEngineMode;
  autoPromptWhenEmpty: boolean;
  defaultCopies: number;
  receiptWidth: '80mm' | '58mm';
  autoCutPaper: boolean;
  openCashDrawer: boolean;
  bridgeUrl: string;
  receiptPrinterId: string | null;
  a4PrinterId: string | null;
  labelPrinterId: string | null;
}

export interface DiscoveredPrinter {
  id: string;
  name: string;
  source: PrinterDiscoverySource;
  connection: PrinterConnection;
  paperSize: PrinterPaperSize;
  details: string;
  status: string;
  isDefault?: boolean;
  vendorId?: number;
  productId?: number;
}

export interface DiscoveryChannelStatus {
  supported: boolean;
  state: 'ready' | 'empty' | 'unsupported' | 'offline' | 'error';
  count: number;
  message: string;
}

export interface PrinterDiscoveryReport {
  checkedAt: string;
  printers: DiscoveredPrinter[];
  channels: Record<PrinterDiscoverySource, DiscoveryChannelStatus>;
}

const STORAGE_KEY = 'gmaarts.printers.v1';
const SETTINGS_KEY = 'gmaarts.printer_settings.v1';

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  useAppPrinterManager: true,
  engine: 'browser',
  autoPromptWhenEmpty: true,
  defaultCopies: 1,
  receiptWidth: '80mm',
  autoCutPaper: true,
  openCashDrawer: false,
  bridgeUrl: 'http://localhost:8182/printers',
  receiptPrinterId: null,
  a4PrinterId: null,
  labelPrinterId: null,
};

export const CONNECTION_LABELS: Record<PrinterConnection, string> = {
  system: 'System / Default Printer',
  usb: 'USB Cable Printer',
  serial: 'USB-Serial / COM Printer',
  network: 'Network / Wi-Fi Printer',
  bluetooth: 'Bluetooth Printer',
  pdf_only: 'Save as PDF Only',
};

export const PAPER_LABELS: Record<PrinterPaperSize, string> = {
  '80mm': '80mm Thermal Roll',
  '58mm': '58mm Thermal Roll',
  a4: 'A4 Sheet',
  letter: 'US Letter',
  label_roll: 'Thermal Sticker Roll',
};

export const SOURCE_LABELS: Record<PrinterDiscoverySource, string> = {
  webusb: 'WebUSB (Direct)',
  webserial: 'Web Serial (COM/USB)',
  webbluetooth: 'Web Bluetooth (BLE)',
  system_os: 'Host OS Spooler (CUPS/Win)',
  local_bridge: 'Local Print Bridge',
};

export const ENGINE_LABELS: Record<PrintEngineMode, string> = {
  browser: 'Browser Print Dialog (Universal)',
  direct_raw: 'Direct WebUSB/Serial ESC/POS (Fallback to Dialog)',
  bridge: 'Local Print Bridge Agent (Silent OS Queue)',
};

export function loadPrinters(): SavedPrinter[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is SavedPrinter =>
        p &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        typeof p.connection === 'string' &&
        typeof p.paperSize === 'string',
    );
  } catch {
    return [];
  }
}

export function savePrinters(printers: SavedPrinter[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(printers));
  } catch {
    // Ignore storage quota / private mode issues
  }
}

export function loadPrinterSettings(): PrinterSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_PRINTER_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_PRINTER_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      useAppPrinterManager:
        typeof parsed?.useAppPrinterManager === 'boolean' ? parsed.useAppPrinterManager : true,
      engine:
        parsed?.engine === 'direct_raw' || parsed?.engine === 'bridge' ? parsed.engine : 'browser',
      autoPromptWhenEmpty:
        typeof parsed?.autoPromptWhenEmpty === 'boolean' ? parsed.autoPromptWhenEmpty : true,
      defaultCopies: Math.max(1, Math.min(5, Number(parsed?.defaultCopies) || 1)),
      receiptWidth: parsed?.receiptWidth === '58mm' ? '58mm' : '80mm',
      autoCutPaper: typeof parsed?.autoCutPaper === 'boolean' ? parsed.autoCutPaper : true,
      openCashDrawer: Boolean(parsed?.openCashDrawer),
      bridgeUrl:
        typeof parsed?.bridgeUrl === 'string' && parsed.bridgeUrl.trim()
          ? parsed.bridgeUrl.trim()
          : DEFAULT_PRINTER_SETTINGS.bridgeUrl,
      receiptPrinterId:
        typeof parsed?.receiptPrinterId === 'string' ? parsed.receiptPrinterId : null,
      a4PrinterId: typeof parsed?.a4PrinterId === 'string' ? parsed.a4PrinterId : null,
      labelPrinterId: typeof parsed?.labelPrinterId === 'string' ? parsed.labelPrinterId : null,
    };
  } catch {
    return { ...DEFAULT_PRINTER_SETTINGS };
  }
}

export function savePrinterSettings(settings: PrinterSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function getDefaultPrinter(
  printers: SavedPrinter[] = loadPrinters(),
): SavedPrinter | null {
  return printers.find((p) => p.isDefault) ?? printers[0] ?? null;
}

export function getPrinterForRole(
  role: PrinterRole,
  printers: SavedPrinter[] = loadPrinters(),
  settings: PrinterSettings = loadPrinterSettings(),
): SavedPrinter | null {
  const roleId =
    role === 'receipt'
      ? settings.receiptPrinterId
      : role === 'a4'
        ? settings.a4PrinterId
        : settings.labelPrinterId;
  if (roleId) {
    const matched = printers.find((p) => p.id === roleId);
    if (matched) return matched;
  }
  return getDefaultPrinter(printers);
}

export function addPrinter(input: {
  name: string;
  connection: PrinterConnection;
  paperSize: PrinterPaperSize;
  address?: string;
  setAsDefault?: boolean;
  source?: PrinterDiscoverySource | 'manual';
  vendorId?: number;
  productId?: number;
}): SavedPrinter[] {
  const existing = loadPrinters();
  // Avoid duplicating an identical discovered printer if already saved
  const duplicate = existing.find(
    (p) =>
      p.name.toLowerCase() === input.name.trim().toLowerCase() &&
      p.connection === input.connection &&
      (input.vendorId === undefined || p.vendorId === input.vendorId) &&
      (input.productId === undefined || p.productId === input.productId),
  );
  if (duplicate) {
    const makeDefault = input.setAsDefault ?? false;
    if (makeDefault) {
      return setDefaultPrinter(duplicate.id);
    }
    return existing;
  }
  const makeDefault = input.setAsDefault ?? existing.length === 0;
  const next: SavedPrinter[] = existing.map((p) => (makeDefault ? { ...p, isDefault: false } : p));
  next.push({
    id: `prt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: input.name.trim(),
    connection: input.connection,
    paperSize: input.paperSize,
    address: (input.address ?? '').trim(),
    isDefault: makeDefault,
    createdAt: new Date().toISOString(),
    source: input.source ?? 'manual',
    vendorId: input.vendorId,
    productId: input.productId,
  });
  savePrinters(next);
  return next;
}

export function setDefaultPrinter(id: string): SavedPrinter[] {
  const next = loadPrinters().map((p) => ({
    ...p,
    isDefault: p.id === id,
  }));
  savePrinters(next);
  return next;
}

export function updatePrinter(
  id: string,
  patch: Partial<Pick<SavedPrinter, 'name' | 'connection' | 'paperSize' | 'address'>>,
): SavedPrinter[] {
  const next = loadPrinters().map((p) => {
    if (p.id !== id) return p;
    return {
      ...p,
      name: patch.name !== undefined ? patch.name.trim() || p.name : p.name,
      connection: patch.connection ?? p.connection,
      paperSize: patch.paperSize ?? p.paperSize,
      address: patch.address !== undefined ? patch.address.trim() : p.address,
    };
  });
  savePrinters(next);
  return next;
}

export function removePrinter(id: string): SavedPrinter[] {
  let next = loadPrinters().filter((p) => p.id !== id);
  if (next.length > 0 && !next.some((p) => p.isDefault)) {
    next = next.map((p, i) => (i === 0 ? { ...p, isDefault: true } : p));
  }
  savePrinters(next);
  // Clear dangling role assignments
  const s = loadPrinterSettings();
  let changed = false;
  if (s.receiptPrinterId === id) {
    s.receiptPrinterId = null;
    changed = true;
  }
  if (s.a4PrinterId === id) {
    s.a4PrinterId = null;
    changed = true;
  }
  if (s.labelPrinterId === id) {
    s.labelPrinterId = null;
    changed = true;
  }
  if (changed) savePrinterSettings(s);
  return next;
}

// ---------- Modern Browser Hardware Discovery (WebUSB / WebSerial / WebBluetooth) ----------

interface NavigatorWithHardware {
  usb?: {
    getDevices: () => Promise<Array<WebUsbDeviceLike>>;
    requestDevice: (opts: { filters: Array<Record<string, unknown>> }) => Promise<WebUsbDeviceLike>;
    addEventListener?: (event: string, listener: () => void) => void;
    removeEventListener?: (event: string, listener: () => void) => void;
  };
  serial?: {
    getPorts: () => Promise<Array<WebSerialPortLike>>;
    requestPort: () => Promise<WebSerialPortLike>;
    addEventListener?: (event: string, listener: () => void) => void;
    removeEventListener?: (event: string, listener: () => void) => void;
  };
  bluetooth?: {
    getDevices?: () => Promise<Array<WebBluetoothDeviceLike>>;
    requestDevice: (opts: {
      acceptAllDevices?: boolean;
      optionalServices?: string[];
    }) => Promise<WebBluetoothDeviceLike>;
  };
}

interface WebUsbEndpointLike {
  endpointNumber: number;
  direction: 'in' | 'out';
  type: string;
}

interface WebUsbAlternateLike {
  alternateSetting: number;
  interfaceClass: number;
  endpoints: WebUsbEndpointLike[];
}

interface WebUsbInterfaceLike {
  interfaceNumber: number;
  alternates: WebUsbAlternateLike[];
}

interface WebUsbDeviceLike {
  vendorId: number;
  productId: number;
  productName?: string;
  manufacturerName?: string;
  serialNumber?: string;
  opened?: boolean;
  configuration?: { interfaces: WebUsbInterfaceLike[] } | null;
  open: () => Promise<void>;
  close: () => Promise<void>;
  selectConfiguration: (value: number) => Promise<void>;
  claimInterface: (interfaceNumber: number) => Promise<void>;
  releaseInterface: (interfaceNumber: number) => Promise<void>;
  transferOut: (endpointNumber: number, data: BufferSource) => Promise<unknown>;
}

interface WebSerialPortLike {
  getInfo: () => { usbVendorId?: number; usbProductId?: number };
  open: (opts: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  writable?: { getWriter: () => { write: (data: Uint8Array) => Promise<void>; releaseLock: () => void } } | null;
}

interface WebBluetoothDeviceLike {
  id: string;
  name?: string;
}

function getNav(): NavigatorWithHardware | null {
  if (typeof navigator === 'undefined') return null;
  return navigator as unknown as NavigatorWithHardware;
}

function formatHex(num: number | undefined): string {
  if (typeof num !== 'number') return '----';
  return num.toString(16).toUpperCase().padStart(4, '0');
}

function inferPaperSize(name: string): PrinterPaperSize {
  const lower = name.toLowerCase();
  if (lower.includes('58')) return '58mm';
  if (lower.includes('label') || lower.includes('zebra') || lower.includes('tsc') || lower.includes('xprinter xp-3') || lower.includes('xprinter xp-4') || lower.includes('brother ql') || lower.includes('dymo')) {
    return 'label_roll';
  }
  if (
    lower.includes('thermal') ||
    lower.includes('receipt') ||
    lower.includes('pos') ||
    lower.includes('tm-t') ||
    lower.includes('tm-m') ||
    lower.includes('star') ||
    lower.includes('bixolon') ||
    lower.includes('80mm') ||
    lower.includes('esc/pos') ||
    lower.includes('xp-80')
  ) {
    return '80mm';
  }
  if (lower.includes('letter')) return 'letter';
  return 'a4';
}

export function getHardwareApiSupport() {
  const nav = getNav();
  const isSecure = typeof window !== 'undefined' ? window.isSecureContext : false;
  return {
    isSecure,
    webusb: Boolean(nav?.usb && isSecure),
    webserial: Boolean(nav?.serial && isSecure),
    webbluetooth: Boolean(nav?.bluetooth && isSecure),
    bluetoothGetDevices: Boolean(nav?.bluetooth?.getDevices && isSecure),
  };
}

export function subscribePrinterHardwareChanges(onChange: () => void): () => void {
  const nav = getNav();
  if (!nav) return () => {};
  nav.usb?.addEventListener?.('connect', onChange);
  nav.usb?.addEventListener?.('disconnect', onChange);
  nav.serial?.addEventListener?.('connect', onChange);
  nav.serial?.addEventListener?.('disconnect', onChange);
  return () => {
    nav.usb?.removeEventListener?.('connect', onChange);
    nav.usb?.removeEventListener?.('disconnect', onChange);
    nav.serial?.removeEventListener?.('connect', onChange);
    nav.serial?.removeEventListener?.('disconnect', onChange);
  };
}

export async function pairWebUsbPrinter(): Promise<DiscoveredPrinter> {
  const nav = getNav();
  if (!nav?.usb) {
    throw new Error(
      'WebUSB is not supported in this browser. Use Chrome or Edge on desktop/Android over HTTPS.',
    );
  }
  const device = await nav.usb.requestDevice({ filters: [] });
  const label =
    [device.manufacturerName, device.productName].filter(Boolean).join(' ').trim() ||
    `USB Device ${formatHex(device.vendorId)}:${formatHex(device.productId)}`;
  return {
    id: `usb_${formatHex(device.vendorId)}_${formatHex(device.productId)}`,
    name: label,
    source: 'webusb',
    connection: 'usb',
    paperSize: inferPaperSize(label) === 'a4' ? '80mm' : inferPaperSize(label),
    details: `VID:${formatHex(device.vendorId)} PID:${formatHex(device.productId)}`,
    status: 'Paired (WebUSB)',
    vendorId: device.vendorId,
    productId: device.productId,
  };
}

export async function pairWebSerialPrinter(): Promise<DiscoveredPrinter> {
  const nav = getNav();
  if (!nav?.serial) {
    throw new Error(
      'Web Serial is not supported in this browser. Use Chrome or Edge on desktop over HTTPS.',
    );
  }
  const port = await nav.serial.requestPort();
  const info = port.getInfo();
  const hasIds = info.usbVendorId !== undefined || info.usbProductId !== undefined;
  const name = hasIds
    ? `Serial Printer (${formatHex(info.usbVendorId)}:${formatHex(info.usbProductId)})`
    : 'USB-Serial / COM Printer';
  return {
    id: `ser_${formatHex(info.usbVendorId)}_${formatHex(info.usbProductId)}`,
    name,
    source: 'webserial',
    connection: 'serial',
    paperSize: '80mm',
    details: hasIds
      ? `USB-Serial VID:${formatHex(info.usbVendorId)} PID:${formatHex(info.usbProductId)}`
      : 'COM / Serial Port',
    status: 'Paired (Web Serial)',
    vendorId: info.usbVendorId,
    productId: info.usbProductId,
  };
}

export async function pairWebBluetoothPrinter(): Promise<DiscoveredPrinter> {
  const nav = getNav();
  if (!nav?.bluetooth) {
    throw new Error(
      'Web Bluetooth is not supported in this browser. Use Chrome on Android/Desktop/macOS.',
    );
  }
  const device = await nav.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: [
      '000018f0-0000-1000-8000-00805f9b34fb', // Common ESC/POS BLE printing service
      '49535343-fe7d-4ae5-8fa9-9fafd205e455', // Transparent UART printer service
      'e7810a71-73ae-499d-8c15-faa9aef0c3f2', // Generic BLE thermal printer service
    ],
  });
  const name = device.name?.trim() || `Bluetooth Printer ${device.id.slice(0, 6)}`;
  return {
    id: `ble_${device.id}`,
    name,
    source: 'webbluetooth',
    connection: 'bluetooth',
    paperSize: inferPaperSize(name) === 'a4' ? '58mm' : inferPaperSize(name),
    details: `BLE ID: ${device.id.slice(0, 12)}`,
    status: 'Paired (Bluetooth)',
  };
}

async function probeLocalBridge(bridgeUrl: string): Promise<{
  status: DiscoveryChannelStatus;
  printers: DiscoveredPrinter[];
}> {
  const cleaned = bridgeUrl.trim();
  if (!cleaned) {
    return {
      status: {
        supported: true,
        state: 'offline',
        count: 0,
        message: 'No local bridge URL configured.',
      },
      printers: [],
    };
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1400);
    const res = await fetch(cleaned, { method: 'GET', signal: controller.signal });
    window.clearTimeout(timer);
    if (!res.ok) {
      return {
        status: {
          supported: true,
          state: 'error',
          count: 0,
          message: `Bridge replied HTTP ${res.status}.`,
        },
        printers: [],
      };
    }
    const data = await res.json();
    const rawList: Array<unknown> = Array.isArray(data)
      ? data
      : Array.isArray(data?.printers)
        ? data.printers
        : [];
    const printers: DiscoveredPrinter[] = rawList
      .map((item, idx): DiscoveredPrinter | null => {
        if (typeof item === 'string' && item.trim()) {
          const name = item.trim();
          return {
            id: `bridge_${idx}_${name}`,
            name,
            source: 'local_bridge',
            connection: 'system',
            paperSize: inferPaperSize(name),
            details: cleaned,
            status: 'Ready (Local Bridge)',
          };
        }
        if (item && typeof item === 'object') {
          const obj = item as {
            name?: string;
            driver?: string;
            port?: string;
            status?: string;
            isDefault?: boolean;
          };
          if (typeof obj.name === 'string' && obj.name.trim()) {
            const name = obj.name.trim();
            return {
              id: `bridge_${idx}_${name}`,
              name,
              source: 'local_bridge',
              connection: 'system',
              paperSize: inferPaperSize(name),
              details: [obj.driver, obj.port].filter(Boolean).join(' · ') || cleaned,
              status: obj.status || 'Ready (Local Bridge)',
              isDefault: Boolean(obj.isDefault),
            };
          }
        }
        return null;
      })
      .filter((x): x is DiscoveredPrinter => Boolean(x));

    return {
      status: {
        supported: true,
        state: printers.length > 0 ? 'ready' : 'empty',
        count: printers.length,
        message:
          printers.length > 0
            ? `Found ${printers.length} printer${printers.length === 1 ? '' : 's'} via local bridge.`
            : 'Bridge connected, but returned 0 printers.',
      },
      printers,
    };
  } catch {
    return {
      status: {
        supported: true,
        state: 'offline',
        count: 0,
        message: 'No local print agent running at this URL (optional).',
      },
      printers: [],
    };
  }
}

export async function discoverAllPrinters(options?: {
  bridgeUrl?: string;
  includeSystemApi?: boolean;
}): Promise<PrinterDiscoveryReport> {
  const nav = getNav();
  const support = getHardwareApiSupport();
  const settings = loadPrinterSettings();
  const bridgeUrl = options?.bridgeUrl ?? settings.bridgeUrl;
  const includeSystemApi = options?.includeSystemApi ?? true;

  const discovered: DiscoveredPrinter[] = [];
  const channels: Record<PrinterDiscoverySource, DiscoveryChannelStatus> = {
    webusb: {
      supported: support.webusb,
      state: support.webusb ? 'empty' : 'unsupported',
      count: 0,
      message: support.webusb
        ? 'No USB printers paired yet. Click Pair USB to authorize one.'
        : 'Requires Chrome/Edge over HTTPS.',
    },
    webserial: {
      supported: support.webserial,
      state: support.webserial ? 'empty' : 'unsupported',
      count: 0,
      message: support.webserial
        ? 'No Serial/COM printers paired yet. Click Pair Serial to authorize one.'
        : 'Requires desktop Chrome/Edge over HTTPS.',
    },
    webbluetooth: {
      supported: support.webbluetooth,
      state: support.webbluetooth ? 'empty' : 'unsupported',
      count: 0,
      message: support.webbluetooth
        ? 'Click Pair Bluetooth to search nearby BLE printers.'
        : 'Requires Chrome on Android, macOS, or Windows.',
    },
    system_os: {
      supported: true,
      state: 'empty',
      count: 0,
      message: 'Not scanned yet.',
    },
    local_bridge: {
      supported: true,
      state: 'offline',
      count: 0,
      message: 'No local print agent running.',
    },
  };

  await Promise.all([
    // 1. WebUSB previously authorized devices (automatic, zero prompt)
    (async () => {
      if (!nav?.usb || !support.isSecure) return;
      try {
        const devices = await nav.usb.getDevices();
        const mapped: DiscoveredPrinter[] = devices.map((d) => {
          const name =
            [d.manufacturerName, d.productName].filter(Boolean).join(' ').trim() ||
            `USB Printer ${formatHex(d.vendorId)}:${formatHex(d.productId)}`;
          return {
            id: `usb_${formatHex(d.vendorId)}_${formatHex(d.productId)}`,
            name,
            source: 'webusb',
            connection: 'usb',
            paperSize: inferPaperSize(name) === 'a4' ? '80mm' : inferPaperSize(name),
            details: `VID:${formatHex(d.vendorId)} PID:${formatHex(d.productId)}`,
            status: 'Connected / Authorized',
            vendorId: d.vendorId,
            productId: d.productId,
          };
        });
        discovered.push(...mapped);
        channels.webusb = {
          supported: true,
          state: mapped.length > 0 ? 'ready' : 'empty',
          count: mapped.length,
          message:
            mapped.length > 0
              ? `Auto-detected ${mapped.length} authorized USB device${mapped.length === 1 ? '' : 's'}.`
              : 'Ready — click Pair USB once to authorize your printer.',
        };
      } catch {
        channels.webusb = {
          supported: false,
          state: 'error',
          count: 0,
          message: 'WebUSB blocked in this view (e.g. embedded preview policy).',
        };
      }
    })(),

    // 2. Web Serial previously authorized ports (automatic, zero prompt)
    (async () => {
      if (!nav?.serial || !support.isSecure) return;
      try {
        const ports = await nav.serial.getPorts();
        const mapped: DiscoveredPrinter[] = ports.map((p, idx) => {
          const info = p.getInfo();
          const hasIds = info.usbVendorId !== undefined || info.usbProductId !== undefined;
          const name = hasIds
            ? `Serial Printer (${formatHex(info.usbVendorId)}:${formatHex(info.usbProductId)})`
            : `Serial / COM Port ${idx + 1}`;
          return {
            id: `ser_${formatHex(info.usbVendorId)}_${formatHex(info.usbProductId)}_${idx}`,
            name,
            source: 'webserial',
            connection: 'serial',
            paperSize: '80mm',
            details: hasIds
              ? `VID:${formatHex(info.usbVendorId)} PID:${formatHex(info.usbProductId)}`
              : 'Serial Port',
            status: 'Authorized',
            vendorId: info.usbVendorId,
            productId: info.usbProductId,
          };
        });
        discovered.push(...mapped);
        channels.webserial = {
          supported: true,
          state: mapped.length > 0 ? 'ready' : 'empty',
          count: mapped.length,
          message:
            mapped.length > 0
              ? `Auto-detected ${mapped.length} authorized Serial port${mapped.length === 1 ? '' : 's'}.`
              : 'Ready — click Pair Serial once to authorize a COM/USB-serial printer.',
        };
      } catch {
        channels.webserial = {
          supported: false,
          state: 'error',
          count: 0,
          message: 'Web Serial blocked in this view (e.g. embedded preview policy).',
        };
      }
    })(),

    // 3. Web Bluetooth previously authorized devices (Chrome flag/support dependent)
    (async () => {
      if (!nav?.bluetooth?.getDevices || !support.isSecure) return;
      try {
        const devices = await nav.bluetooth.getDevices();
        const mapped: DiscoveredPrinter[] = devices.map((d) => {
          const name = d.name?.trim() || `Bluetooth Printer ${d.id.slice(0, 6)}`;
          return {
            id: `ble_${d.id}`,
            name,
            source: 'webbluetooth',
            connection: 'bluetooth',
            paperSize: inferPaperSize(name) === 'a4' ? '58mm' : inferPaperSize(name),
            details: `BLE ID: ${d.id.slice(0, 12)}`,
            status: 'Authorized (BLE)',
          };
        });
        discovered.push(...mapped);
        channels.webbluetooth = {
          supported: true,
          state: mapped.length > 0 ? 'ready' : 'empty',
          count: mapped.length,
          message:
            mapped.length > 0
              ? `Auto-detected ${mapped.length} paired Bluetooth device${mapped.length === 1 ? '' : 's'}.`
              : 'Ready — click Pair Bluetooth to search nearby printers.',
        };
      } catch {
        // Ignore silent getDevices restriction
      }
    })(),

    // 4. Host OS Spooler via backend (/api/printers/system — works automatically on local Windows/macOS/Linux installs)
    (async () => {
      if (!includeSystemApi) return;
      try {
        const res = await authFetch('/api/printers/system');
        if (!res.ok) {
          channels.system_os = {
            supported: false,
            state: 'error',
            count: 0,
            message: 'Sign in to check host OS printers.',
          };
          return;
        }
        const data = (await res.json()) as {
          supported: boolean;
          platform: string;
          source: string;
          printers: Array<{
            name: string;
            driver?: string;
            port?: string;
            status?: string;
            isDefault?: boolean;
          }>;
          note?: string;
        };
        const mapped: DiscoveredPrinter[] = (data.printers ?? []).map((p, idx) => ({
          id: `os_${idx}_${p.name}`,
          name: p.name,
          source: 'system_os',
          connection: 'system',
          paperSize: inferPaperSize(p.name),
          details: [p.driver, p.port].filter(Boolean).join(' · ') || `${data.platform} spooler`,
          status: p.status || 'Ready',
          isDefault: Boolean(p.isDefault),
        }));
        discovered.push(...mapped);
        channels.system_os = {
          supported: data.supported,
          state: mapped.length > 0 ? 'ready' : data.supported ? 'empty' : 'unsupported',
          count: mapped.length,
          message:
            data.note ||
            (mapped.length > 0
              ? `Auto-detected ${mapped.length} OS printer${mapped.length === 1 ? '' : 's'} (${data.source}).`
              : 'No OS printers configured on host.'),
        };
      } catch {
        channels.system_os = {
          supported: false,
          state: 'error',
          count: 0,
          message: 'Could not reach host OS printer check.',
        };
      }
    })(),

    // 5. Optional Local Print Bridge (QZ-style / custom localhost agent)
    (async () => {
      const bridge = await probeLocalBridge(bridgeUrl);
      discovered.push(...bridge.printers);
      channels.local_bridge = bridge.status;
    })(),
  ]);

  return {
    checkedAt: new Date().toISOString(),
    printers: discovered,
    channels,
  };
}

// ---------- Raw ESC/POS Direct Thermal Printing (WebUSB / Web Serial) ----------

export function buildEscPosTestBytes(
  storeName = 'G-Maarts Computer Services',
  openCashDrawer = false,
  autoCut = true,
): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: number[] = [];
  const push = (bytes: ArrayLike<number>) => {
    for (let i = 0; i < bytes.length; i += 1) {
      chunks.push(bytes[i]);
    }
  };
  // ESC @ (initialize printer)
  push([0x1b, 0x40]);
  // Center align + Bold
  push([0x1b, 0x61, 0x01, 0x1b, 0x45, 0x01]);
  push(encoder.encode(`${storeName}\n`));
  push([0x1b, 0x45, 0x00]);
  push(encoder.encode('--------------------------------\n'));
  push(encoder.encode('PRINTER TEST SUCCESSFUL\n'));
  push(encoder.encode(`${new Date().toLocaleString()}\n`));
  push(encoder.encode('Direct ESC/POS Web Connection\n'));
  push(encoder.encode('--------------------------------\n\n\n'));
  // Optional cash drawer kick (ESC p 0 25 250)
  if (openCashDrawer) {
    push([0x1b, 0x70, 0x00, 0x19, 0xfa]);
  }
  // Optional paper cut (GS V 65 3)
  if (autoCut) {
    push([0x1d, 0x56, 0x41, 0x03]);
  }
  return new Uint8Array(chunks);
}

export async function sendRawEscPosToPrinter(
  printer: SavedPrinter,
  bytes: Uint8Array,
): Promise<{ ok: boolean; message: string }> {
  const nav = getNav();
  if (printer.connection === 'usb') {
    if (!nav?.usb) {
      return { ok: false, message: 'WebUSB is unavailable in this browser.' };
    }
    const devices = await nav.usb.getDevices();
    const target = devices.find(
      (d) =>
        (printer.vendorId === undefined || d.vendorId === printer.vendorId) &&
        (printer.productId === undefined || d.productId === printer.productId),
    );
    if (!target) {
      return {
        ok: false,
        message: 'USB printer is not currently connected or authorized. Pair it in Settings → Printers.',
      };
    }
    try {
      await target.open();
      if (!target.configuration) {
        await target.selectConfiguration(1);
      }
      const interfaces = target.configuration?.interfaces ?? [];
      let outIface = -1;
      let outEndpoint = -1;
      for (const iface of interfaces) {
        const alt = iface.alternates[0];
        const ep = alt?.endpoints.find((e) => e.direction === 'out');
        if (ep) {
          outIface = iface.interfaceNumber;
          outEndpoint = ep.endpointNumber;
          break;
        }
      }
      if (outIface < 0 || outEndpoint < 0) {
        await target.close();
        return { ok: false, message: 'Could not find a printable OUT endpoint on this USB device.' };
      }
      await target.claimInterface(outIface);
      await target.transferOut(outEndpoint, bytes as unknown as BufferSource);
      await target.releaseInterface(outIface);
      await target.close();
      return { ok: true, message: `Test page sent directly to ${printer.name}.` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return {
        ok: false,
        message: `Direct USB print blocked (${msg}). On Windows, use the browser print dialog or a local print agent.`,
      };
    }
  }

  if (printer.connection === 'serial') {
    if (!nav?.serial) {
      return { ok: false, message: 'Web Serial is unavailable in this browser.' };
    }
    const ports = await nav.serial.getPorts();
    const target =
      ports.find((p) => {
        const info = p.getInfo();
        return (
          (printer.vendorId === undefined || info.usbVendorId === printer.vendorId) &&
          (printer.productId === undefined || info.usbProductId === printer.productId)
        );
      }) ?? ports[0];
    if (!target) {
      return { ok: false, message: 'Serial printer port not found. Pair it in Settings → Printers.' };
    }
    try {
      await target.open({ baudRate: 9600 });
      const writer = target.writable?.getWriter();
      if (!writer) {
        await target.close();
        return { ok: false, message: 'Serial port is not writable.' };
      }
      await writer.write(bytes);
      writer.releaseLock();
      await target.close();
      return { ok: true, message: `Test page sent directly to ${printer.name}.` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { ok: false, message: `Serial write failed (${msg}).` };
    }
  }

  return {
    ok: false,
    message: 'Direct ESC/POS test print is supported on paired WebUSB or Web Serial thermal printers.',
  };
}

// ---------- Preflight Check & Smooth Browser Print ----------

export interface PrintPreflightResult {
  ok: boolean;
  canPrint: boolean;
  inIframe: boolean;
  imageCount: number;
  imagesReady: number;
  brokenImages: number;
  warnings: string[];
  error?: string;
}

/**
 * Waits for all images inside a printable container to finish loading/decoding
 * and checks whether browser printing is available before triggering window.print().
 */
export async function runPrintPreflight(
  containerEl: HTMLElement | null,
): Promise<PrintPreflightResult> {
  const warnings: string[] = [];
  const canPrint = typeof window !== 'undefined' && typeof window.print === 'function';
  let inIframe = false;
  try {
    inIframe = window.self !== window.top;
  } catch {
    inIframe = true;
  }

  if (!canPrint) {
    return {
      ok: false,
      canPrint: false,
      inIframe,
      imageCount: 0,
      imagesReady: 0,
      brokenImages: 0,
      warnings,
      error: 'Printing is not available in this browser view. Open in a new tab or use Save PDF.',
    };
  }

  if (!containerEl) {
    return {
      ok: false,
      canPrint: true,
      inIframe,
      imageCount: 0,
      imagesReady: 0,
      brokenImages: 0,
      warnings,
      error: 'Printable document content is not ready yet. Please try again.',
    };
  }

  const imgs = Array.from(containerEl.querySelectorAll('img'));
  let imagesReady = 0;
  let brokenImages = 0;

  if (imgs.length > 0) {
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) {
              if (img.naturalWidth > 0) {
                imagesReady += 1;
              } else {
                brokenImages += 1;
              }
              resolve();
              return;
            }
            const timer = window.setTimeout(() => {
              if (img.naturalWidth > 0) {
                imagesReady += 1;
              } else {
                brokenImages += 1;
              }
              resolve();
            }, 2500);

            img.addEventListener(
              'load',
              () => {
                window.clearTimeout(timer);
                imagesReady += 1;
                resolve();
              },
              { once: true },
            );
            img.addEventListener(
              'error',
              () => {
                window.clearTimeout(timer);
                brokenImages += 1;
                resolve();
              },
              { once: true },
            );
          }),
      ),
    );
  }

  if (brokenImages > 0) {
    warnings.push(
      `${brokenImages} image${brokenImages === 1 ? '' : 's'} (e.g. logo or stamp) could not load and may appear blank.`,
    );
  }

  if (inIframe) {
    warnings.push(
      'Running inside an embedded preview. If the print dialog does not open, open the app in a full browser tab.',
    );
  }

  return {
    ok: true,
    canPrint: true,
    inIframe,
    imageCount: imgs.length,
    imagesReady,
    brokenImages,
    warnings,
  };
}

/**
 * Injects a temporary @page rule matched to the document format, waits for
 * images to finish loading, opens the browser print dialog, and cleans up safely.
 */
export async function triggerSmoothPrint(options: {
  containerEl: HTMLElement | null;
  pageCss?: string;
  bodyClass?: string;
  onFinish?: () => void;
}): Promise<PrintPreflightResult> {
  const { containerEl, pageCss, bodyClass, onFinish } = options;
  const preflight = await runPrintPreflight(containerEl);
  if (!preflight.ok) {
    onFinish?.();
    return preflight;
  }

  let styleEl: HTMLStyleElement | null = null;
  if (pageCss) {
    styleEl = document.createElement('style');
    styleEl.setAttribute('data-dynamic-print-page', 'true');
    styleEl.textContent = `@media print { ${pageCss} }`;
    document.head.appendChild(styleEl);
  }

  if (bodyClass) {
    document.body.classList.add(bodyClass);
  }

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    window.removeEventListener('afterprint', cleanup);
    if (bodyClass) {
      document.body.classList.remove(bodyClass);
    }
    if (styleEl?.parentNode) {
      styleEl.parentNode.removeChild(styleEl);
    }
    onFinish?.();
  };

  window.addEventListener('afterprint', cleanup, { once: true });

  await new Promise<void>((resolve) => {
    window.setTimeout(() => {
      try {
        window.print();
      } catch {
        // Ignore blocked print errors cleanly
      }
      window.setTimeout(cleanup, 1200);
      resolve();
    }, 80);
  });

  return preflight;
}
