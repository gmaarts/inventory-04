import { toCanvas } from 'html-to-image';
import { jsPDF } from 'jspdf';
import type { CatalogItem, StoreSettings } from '../types';
import type { PrintablePayload } from '../components/PrintableDocumentModal';
import { formatDateTime, formatMoney, formatShortDate, TICKET_STATUS_LABELS } from '../utils/format';
import {
  applyPdfFooterToDocument,
  getReservedFooterHeightMm,
  loadPdfFooterSettings,
} from './pdfFooter';

export type DocumentPdfPaperMode = '58mm' | '80mm' | 'a4' | 'letter';

export interface GenerateDocumentPdfOptions {
  /** Live rendered `#printable-sheet` DOM node so the exact design (logo, layout, stamp, barcode/QR) is preserved in the PDF. */
  element?: HTMLElement | null;
  /** Matches the active print/toggle format (e.g. 58mm/80mm thermal vs A4/Letter). */
  paperMode?: DocumentPdfPaperMode;
}

export type ShareChannelKey =
  | 'system'
  | 'whatsapp'
  | 'email'
  | 'sms'
  | 'telegram'
  | 'copy'
  | 'download_pdf';

export interface ShareSettings {
  enabled: boolean;
  preferSystemShareOnMobile: boolean;
  allowSystemShare: boolean;
  allowWhatsapp: boolean;
  allowEmail: boolean;
  allowSms: boolean;
  allowTelegram: boolean;
  allowCopy: boolean;
  allowDownloadPdf: boolean;
  attachPdfWhenSupported: boolean;
  includeStoreFooter: boolean;
  defaultMessagePrefix: string;
}

export interface ShareCapabilities {
  hasNativeShare: boolean;
  hasFileShare: boolean;
  hasClipboard: boolean;
  hasImageClipboard: boolean;
  isMobile: boolean;
  platformHint: string;
}

const SHARE_SETTINGS_KEY = 'gmaarts.share_settings.v1';

export const DEFAULT_SHARE_SETTINGS: ShareSettings = {
  enabled: true,
  preferSystemShareOnMobile: true,
  allowSystemShare: true,
  allowWhatsapp: true,
  allowEmail: true,
  allowSms: true,
  allowTelegram: true,
  allowCopy: true,
  allowDownloadPdf: true,
  attachPdfWhenSupported: true,
  includeStoreFooter: true,
  defaultMessagePrefix: '',
};

export function loadShareSettings(): ShareSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SHARE_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SHARE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SHARE_SETTINGS };
    const parsed = JSON.parse(raw);
    return {
      enabled: typeof parsed?.enabled === 'boolean' ? parsed.enabled : true,
      preferSystemShareOnMobile:
        typeof parsed?.preferSystemShareOnMobile === 'boolean'
          ? parsed.preferSystemShareOnMobile
          : true,
      allowSystemShare:
        typeof parsed?.allowSystemShare === 'boolean' ? parsed.allowSystemShare : true,
      allowWhatsapp: typeof parsed?.allowWhatsapp === 'boolean' ? parsed.allowWhatsapp : true,
      allowEmail: typeof parsed?.allowEmail === 'boolean' ? parsed.allowEmail : true,
      allowSms: typeof parsed?.allowSms === 'boolean' ? parsed.allowSms : true,
      allowTelegram: typeof parsed?.allowTelegram === 'boolean' ? parsed.allowTelegram : true,
      allowCopy: typeof parsed?.allowCopy === 'boolean' ? parsed.allowCopy : true,
      allowDownloadPdf:
        typeof parsed?.allowDownloadPdf === 'boolean' ? parsed.allowDownloadPdf : true,
      attachPdfWhenSupported:
        typeof parsed?.attachPdfWhenSupported === 'boolean' ? parsed.attachPdfWhenSupported : true,
      includeStoreFooter:
        typeof parsed?.includeStoreFooter === 'boolean' ? parsed.includeStoreFooter : true,
      defaultMessagePrefix:
        typeof parsed?.defaultMessagePrefix === 'string' ? parsed.defaultMessagePrefix : '',
    };
  } catch {
    return { ...DEFAULT_SHARE_SETTINGS };
  }
}

export function saveShareSettings(next: ShareSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SHARE_SETTINGS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function detectShareCapabilities(): ShareCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      hasNativeShare: false,
      hasFileShare: false,
      hasClipboard: false,
      hasImageClipboard: false,
      isMobile: false,
      platformHint: 'Desktop Browser',
    };
  }
  const hasNativeShare = typeof navigator.share === 'function';
  let hasFileShare = false;
  if (hasNativeShare && typeof navigator.canShare === 'function') {
    try {
      const probe = new File(['ok'], 'test.pdf', { type: 'application/pdf' });
      hasFileShare = navigator.canShare({ files: [probe] });
    } catch {
      hasFileShare = false;
    }
  }
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const isAndroid = /Android/i.test(ua);
  const isCoarse =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const isMobile = isIOS || isAndroid || (isCoarse && window.innerWidth <= 1024);
  const platformHint = isIOS
    ? 'iPhone / iPad'
    : isAndroid
      ? 'Android Device'
      : isCoarse
        ? 'Touch Tablet'
        : /Mac/i.test(ua)
          ? 'macOS Desktop'
          : /Win/i.test(ua)
            ? 'Windows Desktop'
            : 'Desktop Browser';

  const hasImageClipboard =
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined';

  return {
    hasNativeShare,
    hasFileShare,
    hasClipboard: Boolean(navigator.clipboard?.writeText),
    hasImageClipboard,
    isMobile,
    platformHint,
  };
}

function formatDocFooter(settings: StoreSettings, shareSettings: ShareSettings): string {
  if (!shareSettings.includeStoreFooter) return '';
  const lines: string[] = [];
  if (settings.mobileMoneyAccount) {
    lines.push(`${settings.mobileMoneyName || 'M-Pesa'}: ${settings.mobileMoneyAccount}`);
  }
  const contact = [settings.storePhone, settings.storeEmail, settings.website]
    .filter(Boolean)
    .join(' · ');
  if (contact) lines.push(contact);
  if (settings.receiptFooter) lines.push(settings.receiptFooter);
  return lines.length > 0 ? `\n\n${lines.join('\n')}` : '';
}

function safeFileSlug(val: string): string {
  return (
    val
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'document'
  );
}

export interface PrintableShareBundle {
  title: string;
  filename: string;
  text: string;
  recipientPhone: string;
  recipientEmail: string;
}

export function buildPrintableShareBundle(
  payload: PrintablePayload,
  settings: StoreSettings,
  shareSettings: ShareSettings = loadShareSettings(),
): PrintableShareBundle {
  const prefix = shareSettings.defaultMessagePrefix.trim();
  const intro = prefix ? `${prefix}\n\n` : '';
  const footer = formatDocFooter(settings, shareSettings);

  if (payload.kind === 'sale') {
    const s = payload.sale;
    const itemLines = s.items.map(
      (it) =>
        `• ${it.itemName} (${it.qty} × ${formatMoney(it.unitPriceCents, settings)}) = ${formatMoney(it.lineTotalCents, settings)}${it.serialNo ? ` [SN: ${it.serialNo}]` : ''}`,
    );
    const body = [
      `${settings.storeName}`,
      `${s.status === 'voided' ? 'VOIDED TAX RECEIPT' : 'OFFICIAL TAX RECEIPT'} · ${s.receiptNo}`,
      `Date: ${formatDateTime(s.createdAt)}`,
      `Customer: ${s.customerName}`,
      `Payment: ${s.paymentMethod}${s.paymentReference ? ` (${s.paymentReference})` : ''}`,
      '',
      ...itemLines,
      '',
      `Subtotal: ${formatMoney(s.subtotalCents, settings)}`,
      ...(s.discountCents > 0 ? [`Discount: -${formatMoney(s.discountCents, settings)}`] : []),
      `${settings.taxLabel}: ${formatMoney(s.taxCents, settings)}`,
      `TOTAL PAID: ${formatMoney(s.totalCents, settings)}`,
    ].join('\n');
    return {
      title: `Receipt ${s.receiptNo} - ${settings.storeName}`,
      filename: `receipt-${safeFileSlug(s.receiptNo)}.pdf`,
      text: `${intro}${body}${footer}`,
      recipientPhone: '',
      recipientEmail: '',
    };
  }

  if (payload.kind === 'document') {
    const d = payload.document;
    const labelMap: Record<string, string> = {
      quotation: 'QUOTATION / PROFORMA',
      invoice: 'TAX INVOICE',
      delivery_note: 'DELIVERY NOTE',
      credit_note: 'CREDIT NOTE',
      receipt: 'OFFICIAL TAX RECEIPT',
    };
    const docTitle = labelMap[d.docType] ?? 'COMMERCIAL DOCUMENT';
    const isDelivery = d.docType === 'delivery_note';
    const itemLines = d.items.map((it) =>
      isDelivery
        ? `• ${it.itemName} × ${it.qty}${it.serialNo ? ` [SN: ${it.serialNo}]` : ''}`
        : `• ${it.itemName} (${it.qty} × ${formatMoney(it.unitPriceCents, settings)}) = ${formatMoney(it.lineTotalCents, settings)}`,
    );
    const balance = Math.max(0, d.totalCents - d.paidCents);
    const body = [
      `${settings.storeName}`,
      `${docTitle} · ${d.docNo}`,
      `Issued: ${formatShortDate(d.issueDate)}${d.dueDate ? ` · Due: ${formatShortDate(d.dueDate)}` : ''}`,
      `Customer: ${d.customerName}${d.customerCompany ? ` (${d.customerCompany})` : ''}`,
      ...(d.referenceNo ? [`Ref: ${d.referenceNo}`] : []),
      '',
      ...itemLines,
      ...(!isDelivery
        ? [
            '',
            `Subtotal: ${formatMoney(d.subtotalCents, settings)}`,
            ...(d.discountCents > 0
              ? [`Discount: -${formatMoney(d.discountCents, settings)}`]
              : []),
            `${settings.taxLabel}: ${formatMoney(d.taxCents, settings)}`,
            `TOTAL: ${formatMoney(d.totalCents, settings)}`,
            ...(d.docType === 'invoice'
              ? [
                  `Paid: ${formatMoney(d.paidCents, settings)}`,
                  `Balance Due: ${formatMoney(balance, settings)}`,
                ]
              : []),
          ]
        : []),
      ...(d.notes ? ['', `Notes: ${d.notes}`] : []),
    ].join('\n');
    return {
      title: `${docTitle} ${d.docNo} - ${settings.storeName}`,
      filename: `${safeFileSlug(d.docType)}-${safeFileSlug(d.docNo)}.pdf`,
      text: `${intro}${body}${footer}`,
      recipientPhone: d.customerPhone || '',
      recipientEmail: d.customerEmail || '',
    };
  }

  if (payload.kind === 'ticket') {
    const t = payload.ticket;
    const total = t.finalCents > 0 ? t.finalCents : t.estimatedCents;
    const balance = Math.max(0, total - t.depositCents);
    const body = [
      `${settings.storeName}`,
      `SERVICE JOB CARD · ${t.ticketNo}`,
      `Status: ${TICKET_STATUS_LABELS[t.status] ?? t.status}`,
      `Date: ${formatDateTime(t.intakeDate)}`,
      `Customer: ${t.customerName}${t.customerPhone ? ` (${t.customerPhone})` : ''}`,
      `Device: ${t.deviceType} · ${t.deviceModel}${t.serialNo ? ` · SN: ${t.serialNo}` : ''}`,
      `Issue: ${t.issueSummary}`,
      `Technician: ${t.technician}`,
      '',
      `Total / Estimate: ${formatMoney(total, settings)}`,
      `Deposit Paid: ${formatMoney(t.depositCents, settings)}`,
      `Balance Due: ${formatMoney(balance, settings)}`,
    ].join('\n');
    return {
      title: `Job Card ${t.ticketNo} - ${settings.storeName}`,
      filename: `job-card-${safeFileSlug(t.ticketNo)}.pdf`,
      text: `${intro}${body}${footer}`,
      recipientPhone: t.customerPhone || '',
      recipientEmail: '',
    };
  }

  if (payload.kind === 'z_report') {
    const sh = payload.shift;
    const body = [
      `${settings.storeName}`,
      `SHIFT Z-REPORT #${sh.id}`,
      `Cashier: ${sh.openedBy}`,
      `Opened: ${formatDateTime(sh.openedAt)}`,
      `Closed: ${sh.closedAt ? formatDateTime(sh.closedAt) : 'Active Shift'}`,
      '',
      `Opening Float: ${formatMoney(sh.openingFloatCents, settings)}`,
      `Total Shift Sales: ${formatMoney(sh.totalSalesCents, settings)}`,
      `Expected Cash: ${formatMoney(sh.expectedCashCents, settings)}`,
      `Counted Cash: ${formatMoney(sh.countedCashCents, settings)}`,
      `Variance: ${formatMoney(sh.varianceCents, settings)}`,
      ...(sh.notes ? [`Notes: ${sh.notes}`] : []),
    ].join('\n');
    return {
      title: `Z-Report Shift #${sh.id} - ${settings.storeName}`,
      filename: `z-report-shift-${sh.id}.pdf`,
      text: `${intro}${body}${footer}`,
      recipientPhone: '',
      recipientEmail: '',
    };
  }

  // summary_report
  const metricsLines = payload.metrics.map((m) => `• ${m.label}: ${m.value}`);
  const rowPreview = payload.rows
    .slice(0, 12)
    .map((r) => r.filter(Boolean).join(' | '));
  const body = [
    `${settings.storeName}`,
    `${payload.title}`,
    `${payload.subtitle}`,
    '',
    ...metricsLines,
    ...(rowPreview.length > 0 ? ['', ...rowPreview] : []),
    ...(payload.rows.length > 12 ? [`...and ${payload.rows.length - 12} more rows`] : []),
  ].join('\n');
  return {
    title: `${payload.title} - ${settings.storeName}`,
    filename: `${safeFileSlug(payload.title)}-${new Date().toISOString().slice(0, 10)}.pdf`,
    text: `${intro}${body}${footer}`,
    recipientPhone: '',
    recipientEmail: '',
  };
}

export function buildLabelShareBundle(
  items: CatalogItem[],
  settings: StoreSettings,
  totalStickers: number,
  sheetsCount: number,
  shareSettings: ShareSettings = loadShareSettings(),
): PrintableShareBundle {
  const prefix = shareSettings.defaultMessagePrefix.trim();
  const intro = prefix ? `${prefix}\n\n` : '';
  const footer = formatDocFooter(settings, shareSettings);
  const lines = items
    .slice(0, 20)
    .map(
      (it) =>
        `• ${it.name} (${it.sku}) — ${formatMoney(it.priceCents, settings)}`,
    );
  const body = [
    `${settings.storeName}`,
    `BARCODE LABEL SHEET`,
    `${items.length} product${items.length === 1 ? '' : 's'} · ${totalStickers} sticker${totalStickers === 1 ? '' : 's'} · ${sheetsCount} page${sheetsCount === 1 ? '' : 's'}`,
    '',
    ...lines,
    ...(items.length > 20 ? [`...and ${items.length - 20} more products`] : []),
  ].join('\n');
  return {
    title: `Barcode Labels (${totalStickers}) - ${settings.storeName}`,
    filename: `barcode-labels-${new Date().toISOString().slice(0, 10)}.pdf`,
    text: `${intro}${body}${footer}`,
    recipientPhone: '',
    recipientEmail: '',
  };
}

function waitWithTimeout(promise: Promise<unknown>, ms: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    const timer = window.setTimeout(finish, ms);
    promise.then(
      () => {
        window.clearTimeout(timer);
        finish();
      },
      () => {
        window.clearTimeout(timer);
        finish();
      },
    );
  });
}

function waitForImagesInDoc(doc: Document, timeoutMs = 2500): Promise<void> {
  const imgs = Array.from(doc.querySelectorAll('img'));
  if (imgs.length === 0) return Promise.resolve();
  const pending = imgs.map((img) => {
    if (img.complete) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => resolve();
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
    });
  });
  return waitWithTimeout(Promise.all(pending), timeoutMs);
}

/**
 * Scans slightly upward from `targetY` for a clean white horizontal row so A4/Letter
 * multi-page PDFs never slice straight across a line of text or table border.
 */
function findCleanBreakRow(
  canvas: HTMLCanvasElement,
  targetY: number,
  searchUpPx: number,
): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return targetY;
  const minY = Math.max(1, targetY - searchUpPx);
  const w = canvas.width;
  const sampleStep = Math.max(1, Math.floor(w / 240));
  for (let y = targetY; y >= minY; y -= 1) {
    let allWhite = true;
    const row = ctx.getImageData(0, y, w, 1).data;
    for (let x = 0; x < w; x += sampleStep) {
      const i = x * 4;
      if (row[i] < 248 || row[i + 1] < 248 || row[i + 2] < 248) {
        allWhite = false;
        break;
      }
    }
    if (allWhite) return y;
  }
  return targetY;
}

function isExternalHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  if (url.startsWith('data:') || url.startsWith('blob:')) return false;
  try {
    const parsed = new URL(url, window.location.href);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.origin !== window.location.origin
    );
  } catch {
    return false;
  }
}

async function captureElementToCanvasInIframe(
  sourceEl: HTMLElement,
  paperMode: DocumentPdfPaperMode,
): Promise<HTMLCanvasElement> {
  const isThermal58 = paperMode === '58mm';
  const isThermal80 = paperMode === '80mm';
  const isThermal = isThermal58 || isThermal80;
  const targetWidthPx = isThermal58 ? 228 : isThermal80 ? 320 : 768;
  const pixelRatio = isThermal ? 3 : 2;

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.left = '-12000px';
  iframe.style.top = '0';
  iframe.style.width = `${Math.max(1200, targetWidthPx + 80)}px`;
  iframe.style.height = '1800px';
  iframe.style.border = '0';
  // Use opacity:0 instead of visibility:hidden so browsers still run paint & rAF reliably
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.style.background = '#ffffff';
  iframe.style.zIndex = '-1';
  document.body.appendChild(iframe);

  const runWithDeadline = <T,>(p: Promise<T>, ms: number, label: string): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error(`${label} timed out`)), ms);
      p.then(
        (val) => {
          window.clearTimeout(timer);
          resolve(val);
        },
        (err) => {
          window.clearTimeout(timer);
          reject(err);
        },
      );
    });

  try {
    const iframeDoc = iframe.contentDocument;
    const iframeWin = iframe.contentWindow;
    if (!iframeDoc || !iframeWin) {
      throw new Error('Could not initialize PDF render frame.');
    }

    iframeDoc.open();
    iframeDoc.write('<!doctype html><html><head><meta charset="utf-8" /></head><body></body></html>');
    iframeDoc.close();

    // Clone stylesheets so Tailwind v4 tokens, typography, and custom styles match identically
    const headNodes = Array.from(document.head.querySelectorAll('link[rel="stylesheet"], style'));
    const stylesheetLoads: Promise<void>[] = [];
    for (const node of headNodes) {
      if (node.tagName === 'LINK') {
        const srcLink = node as HTMLLinkElement;
        const cloned = iframeDoc.createElement('link');
        cloned.rel = 'stylesheet';
        cloned.href = srcLink.href;
        cloned.crossOrigin = 'anonymous';
        stylesheetLoads.push(
          new Promise<void>((resolve) => {
            cloned.addEventListener('load', () => resolve(), { once: true });
            cloned.addEventListener('error', () => resolve(), { once: true });
          }),
        );
        iframeDoc.head.appendChild(cloned);
      } else {
        iframeDoc.head.appendChild(node.cloneNode(true));
      }
    }

    // Force exact 16px root font-size so phone/tablet 70% UI scaling never shrinks exported PDFs
    const baseStyle = iframeDoc.createElement('style');
    baseStyle.textContent = `
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        font-size: 16px !important;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      * {
        box-sizing: border-box;
      }
    `;
    iframeDoc.head.appendChild(baseStyle);

    // Clone live printable sheet (includes active toggles: Logo, Code, Sign & Stamp, Barcode, QR)
    const clone = sourceEl.cloneNode(true) as HTMLElement;
    clone.style.width = `${targetWidthPx}px`;
    clone.style.maxWidth = `${targetWidthPx}px`;
    clone.style.minWidth = `${targetWidthPx}px`;
    clone.style.margin = '0';
    clone.style.border = 'none';
    clone.style.boxShadow = 'none';
    clone.style.borderRadius = '0';
    clone.style.backgroundColor = '#ffffff';
    clone.style.padding = isThermal58 ? '10px' : isThermal80 ? '16px' : '28px';
    iframeDoc.body.appendChild(clone);

    if (stylesheetLoads.length > 0) {
      await waitWithTimeout(Promise.all(stylesheetLoads), 1200);
    }
    if (iframeDoc.fonts?.ready) {
      await waitWithTimeout(iframeDoc.fonts.ready, 1000);
    }
    await waitForImagesInDoc(iframeDoc, 1500);

    // Let layout settle cleanly (with timeout guard in case browser throttles hidden rAF)
    await waitWithTimeout(
      new Promise<void>((resolve) =>
        iframeWin.requestAnimationFrame(() => iframeWin.requestAnimationFrame(() => resolve())),
      ),
      400,
    );

    const fullH = Math.max(120, Math.ceil(clone.scrollHeight || sourceEl.scrollHeight || 400));
    iframe.style.height = `${fullH + 40}px`;

    const captureOpts = {
      backgroundColor: '#ffffff',
      pixelRatio,
      width: targetWidthPx,
      height: fullH,
      cacheBust: false,
      style: {
        margin: '0',
        border: 'none',
        boxShadow: 'none',
      },
    };

    try {
      return await runWithDeadline(toCanvas(clone, captureOpts), 6000, 'Receipt render');
    } catch {
      try {
        return await runWithDeadline(
          toCanvas(clone, { ...captureOpts, skipFonts: true }),
          5000,
          'Receipt render',
        );
      } catch {
        const imgs = Array.from(clone.querySelectorAll('img'));
        for (const img of imgs) {
          if (isExternalHttpUrl(img.getAttribute('src'))) img.remove();
        }
        const svgImgs = Array.from(clone.querySelectorAll('image'));
        for (const sImg of svgImgs) {
          const href = sImg.getAttribute('href') || sImg.getAttribute('xlink:href');
          if (isExternalHttpUrl(href)) sImg.remove();
        }
        return await runWithDeadline(
          toCanvas(clone, { ...captureOpts, skipFonts: true }),
          5000,
          'Receipt render',
        );
      }
    }
  } finally {
    iframe.remove();
  }
}

function extractPayloadDocMeta(payload: PrintablePayload): { docRef: string; docTitle: string } {
  if (payload.kind === 'sale') return { docRef: payload.sale.receiptNo, docTitle: 'Tax Receipt' };
  if (payload.kind === 'document') {
    return { docRef: payload.document.docNo, docTitle: payload.document.docType.replace('_', ' ') };
  }
  if (payload.kind === 'ticket') return { docRef: payload.ticket.ticketNo, docTitle: 'Job Card' };
  if (payload.kind === 'z_report') return { docRef: `Z-SHIFT-${payload.shift.id}`, docTitle: 'Z-Report' };
  return { docRef: new Date().toISOString().slice(0, 10), docTitle: payload.title };
}

function buildPdfFromCanvas(
  canvas: HTMLCanvasElement,
  paperMode: DocumentPdfPaperMode,
  footerReserveMm = 0,
): jsPDF {
  const isThermal = paperMode === '58mm' || paperMode === '80mm';

  if (isThermal) {
    const pageW = paperMode === '58mm' ? 58 : 80;
    const marginX = 2;
    const marginTop = 3;
    const marginBottom = Math.max(3, footerReserveMm);
    const drawW = pageW - marginX * 2;
    const drawH = (canvas.height * drawW) / canvas.width;
    const pageH = Math.max(40, drawH + marginTop + marginBottom);

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: [pageW, pageH],
      compress: true,
    });
    const imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', marginX, marginTop, drawW, drawH, undefined, 'FAST');
    return pdf;
  }

  // A4 or US Letter portrait with smart multi-page whitespace slicing
  const format = paperMode === 'letter' ? 'letter' : 'a4';
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format,
    compress: true,
  });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const marginX = 8;
  const marginTop = 8;
  const marginBottom = Math.max(8, footerReserveMm + 3);
  const contentW = pageW - marginX * 2;
  const contentH = pageH - marginTop - marginBottom;
  const totalImgH = (canvas.height * contentW) / canvas.width;

  if (totalImgH <= contentH + 0.5) {
    const imgData = canvas.toDataURL('image/png');
    pdf.addImage(imgData, 'PNG', marginX, marginTop, contentW, totalImgH, undefined, 'FAST');
    return pdf;
  }

  const pxPerMm = canvas.width / contentW;
  const pageSliceMaxPx = Math.floor(contentH * pxPerMm);
  const searchUpPx = Math.min(80, Math.floor(pageSliceMaxPx * 0.08));
  let cursorY = 0;
  let pageIndex = 0;

  while (cursorY < canvas.height - 2) {
    if (pageIndex > 0) pdf.addPage();
    const remaining = canvas.height - cursorY;
    let sliceH = remaining;
    if (remaining > pageSliceMaxPx) {
      const targetEnd = cursorY + pageSliceMaxPx;
      const cleanEnd = findCleanBreakRow(canvas, targetEnd, searchUpPx);
      sliceH = Math.max(Math.floor(pageSliceMaxPx * 0.5), cleanEnd - cursorY);
    }

    const sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = canvas.width;
    sliceCanvas.height = sliceH;
    const sCtx = sliceCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#ffffff';
      sCtx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      sCtx.drawImage(canvas, 0, cursorY, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
    }
    const drawH = sliceH / pxPerMm;
    pdf.addImage(
      sliceCanvas.toDataURL('image/png'),
      'PNG',
      marginX,
      marginTop,
      contentW,
      drawH,
      undefined,
      'FAST',
    );
    cursorY += sliceH;
    pageIndex += 1;
  }

  return pdf;
}

export interface BuiltDocumentAsset {
  file: File;
  filename: string;
  pdf?: jsPDF;
  previewUrl?: string;
  imageBlob?: Blob | null;
  usedVisualCapture?: boolean;
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), type);
    } catch {
      resolve(null);
    }
  });
}

/**
 * Generates a crisp PDF File preserving the exact visual design of the printable receipt
 * or document (logo, typography, colors, borders, digital stamp, barcode, and QR code).
 * Also returns a preview image URL and PNG blob for instant modal preview and Copy Image.
 */
export async function generateDocumentPdfFile(
  payload: PrintablePayload,
  settings: StoreSettings,
  options?: GenerateDocumentPdfOptions,
): Promise<BuiltDocumentAsset> {
  const bundle = buildPrintableShareBundle(payload, settings, {
    ...loadShareSettings(),
    defaultMessagePrefix: '',
    includeStoreFooter: true,
  });

  const inferredThermal = payload.kind === 'sale' || payload.kind === 'z_report';
  const paperMode: DocumentPdfPaperMode =
    options?.paperMode ?? (inferredThermal ? '80mm' : 'a4');
  const isThermalMode = paperMode === '58mm' || paperMode === '80mm';
  const footerKind: 'a4' | 'thermal' = isThermalMode ? 'thermal' : 'a4';
  const footerPrefs = loadPdfFooterSettings();
  const footerReserveMm = getReservedFooterHeightMm(footerPrefs, footerKind);
  const docMeta = extractPayloadDocMeta(payload);

  // Primary path: exact visual capture of the live designed `#printable-sheet`
  if (typeof window !== 'undefined' && typeof document !== 'undefined' && options?.element) {
    try {
      const canvas = await captureElementToCanvasInIframe(options.element, paperMode);
      const pdf = buildPdfFromCanvas(canvas, paperMode, footerReserveMm);
      applyPdfFooterToDocument(
        pdf,
        {
          settings,
          docRef: docMeta.docRef,
          docTitle: docMeta.docTitle,
          kind: footerKind,
        },
        footerPrefs,
      );
      const blob = pdf.output('blob');
      const file = new File([blob], bundle.filename, { type: 'application/pdf' });
      const imageBlob = await canvasToBlob(canvas, 'image/png');
      let previewUrl: string | undefined;
      try {
        previewUrl = canvas.toDataURL('image/png');
      } catch {
        previewUrl = undefined;
      }
      return {
        file,
        filename: bundle.filename,
        pdf,
        previewUrl,
        imageBlob,
        usedVisualCapture: true,
      };
    } catch {
      // Fall through cleanly to structured jsPDF fallback below
    }
  }

  // Fallback path (used only if live DOM element isn't available or capture fails)
  const isThermal = paperMode === '58mm' || paperMode === '80mm';
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format:
      paperMode === '58mm'
        ? [58, 220]
        : paperMode === '80mm'
          ? [80, 220]
          : paperMode === 'letter'
            ? 'letter'
            : 'a4',
    compress: true,
  });

  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const marginX = isThermal ? 5 : 14;
  const maxW = pageW - marginX * 2;
  let y = isThermal ? 9 : 16;

  // Store header
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(isThermal ? 11 : 15);
  pdf.setTextColor(15, 23, 42);
  pdf.text(settings.storeName || 'Store Document', isThermal ? pageW / 2 : marginX, y, {
    align: isThermal ? 'center' : 'left',
  });
  y += isThermal ? 4.5 : 5.5;

  const addr = [settings.streetAddress, settings.branchLocation, settings.storePhone]
    .filter(Boolean)
    .join(' · ');
  if (addr) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(isThermal ? 7 : 8.5);
    pdf.setTextColor(100, 116, 139);
    const addrLines = pdf.splitTextToSize(addr, maxW) as string[];
    for (const ln of addrLines) {
      pdf.text(ln, isThermal ? pageW / 2 : marginX, y, {
        align: isThermal ? 'center' : 'left',
      });
      y += isThermal ? 3.2 : 4;
    }
  }

  // Divider
  y += 1.5;
  pdf.setDrawColor(203, 213, 225);
  pdf.setLineWidth(0.3);
  pdf.line(marginX, y, pageW - marginX, y);
  y += isThermal ? 4.5 : 6;

  // Structured body
  const writeLine = (
    text: string,
    opts?: { bold?: boolean; size?: number; color?: [number, number, number]; gap?: number },
  ) => {
    const size = opts?.size ?? (isThermal ? 7.5 : 9.5);
    const lineH = size * 0.44;
    pdf.setFont('helvetica', opts?.bold ? 'bold' : 'normal');
    pdf.setFontSize(size);
    pdf.setTextColor(...(opts?.color ?? [30, 41, 59]));
    const wrapped = pdf.splitTextToSize(text, maxW) as string[];
    for (const ln of wrapped) {
      if (y > pageH - (isThermal ? 8 : 14)) {
        pdf.addPage();
        y = isThermal ? 9 : 16;
      }
      pdf.text(ln, marginX, y);
      y += lineH;
    }
    if (opts?.gap) y += opts.gap;
  };

  const lines = bundle.text.split('\n').slice(1); // skip duplicated storeName
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      y += isThermal ? 2 : 3;
      continue;
    }
    const isTotal = /^TOTAL\b|^TOTAL PAID|^Grand Total|^Balance Due/i.test(line);
    const isHeader =
      /^(OFFICIAL TAX RECEIPT|VOIDED TAX RECEIPT|QUOTATION|TAX INVOICE|DELIVERY NOTE|CREDIT NOTE|SERVICE JOB CARD|SHIFT Z-REPORT)/i.test(
        line,
      );
    writeLine(line, {
      bold: isTotal || isHeader,
      size: isHeader ? (isThermal ? 8.5 : 11.5) : isTotal ? (isThermal ? 8.5 : 10.5) : undefined,
      color: isTotal || isHeader ? [15, 23, 42] : [51, 65, 85],
      gap: isHeader ? 1.5 : 0.4,
    });
  }

  applyPdfFooterToDocument(
    pdf,
    {
      settings,
      docRef: docMeta.docRef,
      docTitle: docMeta.docTitle,
      kind: footerKind,
    },
    footerPrefs,
  );
  const blob = pdf.output('blob');
  const file = new File([blob], bundle.filename, { type: 'application/pdf' });
  return { file, filename: bundle.filename, pdf, usedVisualCapture: false };
}

export function downloadDocumentFile(file: Blob, filename: string): void {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function fileToBase64(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read PDF file for upload.'));
    reader.readAsDataURL(file);
  });
}

export async function copyImageBlobToClipboard(blob: Blob): Promise<boolean> {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.clipboard?.write !== 'function' ||
    typeof ClipboardItem === 'undefined'
  ) {
    return false;
  }
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function shareViaSystemSheet(opts: {
  title: string;
  text?: string;
  file?: File | null;
}): Promise<{ status: 'shared' | 'cancelled' | 'unsupported' | 'error'; message?: string }> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return {
      status: 'unsupported',
      message: 'This browser does not expose a native file share sheet.',
    };
  }

  const canShareFile =
    Boolean(opts.file) &&
    typeof navigator.canShare === 'function' &&
    (() => {
      try {
        return navigator.canShare({ files: [opts.file!] });
      } catch {
        return false;
      }
    })();

  if (opts.file && !canShareFile) {
    return {
      status: 'unsupported',
      message: 'This browser cannot attach PDF files via the system share sheet.',
    };
  }

  try {
    if (opts.file && canShareFile) {
      // Share the actual document file itself (without dumping a plain-text summary)
      await navigator.share({
        title: opts.title,
        files: [opts.file],
      });
    } else if (opts.text) {
      await navigator.share({
        title: opts.title,
        text: opts.text,
      });
    } else {
      return {
        status: 'unsupported',
        message: 'No shareable document file is supported on this browser.',
      };
    }
    return { status: 'shared' };
  } catch (err) {
    const name = (err as { name?: string })?.name;
    if (name === 'AbortError') {
      return { status: 'cancelled' };
    }
    return {
      status: 'error',
      message: err instanceof Error ? err.message : 'Could not open system share sheet.',
    };
  }
}

export function normalizeSharePhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  return digits;
}

export function launchShareLink(url: string): void {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Opens WhatsApp chat without dumping plain-text receipt content so the user attaches/pastes the document. */
export function openWhatsAppChat(phone = ''): void {
  const cleanPhone = normalizeSharePhone(phone);
  const url = cleanPhone ? `https://wa.me/${cleanPhone}` : 'https://web.whatsapp.com/';
  launchShareLink(url);
}

export function openWhatsAppShare(text: string, phone = ''): void {
  const cleanPhone = normalizeSharePhone(phone);
  const encoded = encodeURIComponent(text);
  const url = cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
  launchShareLink(url);
}

/** Opens email compose window addressed to the recipient with a brief note referencing the attached PDF filename. */
export function openEmailDraft(subject: string, filename: string, toEmail = ''): void {
  const cleanEmail = toEmail.trim();
  const briefNote = `Please find attached the PDF document: ${filename}`;
  const url = `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(briefNote)}`;
  const a = document.createElement('a');
  a.href = url;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function openEmailShare(subject: string, body: string, toEmail = ''): void {
  const cleanEmail = toEmail.trim();
  const url = `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const a = document.createElement('a');
  a.href = url;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function openSmsShare(text: string, phone = ''): void {
  const cleanPhone = phone.replace(/[^\d+]/g, '');
  const sep = /iPhone|iPad|iPod/i.test(navigator.userAgent || '') ? '&' : '?';
  const url = `sms:${cleanPhone}${sep}body=${encodeURIComponent(text)}`;
  const a = document.createElement('a');
  a.href = url;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/** Opens Telegram Web/app without dumping plain-text receipt content so the user attaches/pastes the document. */
export function openTelegramApp(): void {
  launchShareLink('https://web.telegram.org/');
}

export function openTelegramShare(text: string): void {
  const url = `https://t.me/share/url?url=${encodeURIComponent(' ')}&text=${encodeURIComponent(text)}`;
  launchShareLink(url);
}

export async function copyShareText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
