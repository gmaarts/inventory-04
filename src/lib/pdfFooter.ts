import type { jsPDF } from 'jspdf';
import type { StoreSettings } from '../types';

export type PageNumberFormat = 'page_x_of_y' | 'x_of_y' | 'x_slash_y' | 'page_x';
export type FooterAlign = 'left' | 'center' | 'right';
export type FooterTextColor = 'muted' | 'slate' | 'dark' | 'blue';

export interface PdfFooterSettings {
  enabled: boolean;
  showOnA4Documents: boolean;
  showOnLabelSheets: boolean;
  showOnThermalReceipts: boolean;
  showDividerLine: boolean;
  showPageNumbers: boolean;
  pageNumberFormat: PageNumberFormat;
  pageNumberAlign: FooterAlign;
  skipPageNumberOnSinglePage: boolean;
  showStoreContact: boolean;
  showDocumentRef: boolean;
  showGeneratedDate: boolean;
  customText: string;
  footerTag: string;
  fontSizePt: number;
  textColor: FooterTextColor;
  bottomMarginMm: number;
}

const PDF_FOOTER_STORAGE_KEY = 'gmaarts.pdf_footer.v1';

export const DEFAULT_PDF_FOOTER_SETTINGS: PdfFooterSettings = {
  enabled: true,
  showOnA4Documents: true,
  showOnLabelSheets: true,
  showOnThermalReceipts: false,
  showDividerLine: true,
  showPageNumbers: true,
  pageNumberFormat: 'page_x_of_y',
  pageNumberAlign: 'right',
  skipPageNumberOnSinglePage: false,
  showStoreContact: true,
  showDocumentRef: true,
  showGeneratedDate: true,
  customText: '',
  footerTag: '',
  fontSizePt: 7.5,
  textColor: 'muted',
  bottomMarginMm: 5,
};

export const FOOTER_COLOR_MAP: Record<FooterTextColor, { label: string; hex: string; rgb: [number, number, number] }> = {
  muted: { label: 'Muted Gray', hex: '#64748b', rgb: [100, 116, 139] },
  slate: { label: 'Slate', hex: '#475569', rgb: [71, 85, 105] },
  dark: { label: 'Charcoal', hex: '#0f172a', rgb: [15, 23, 42] },
  blue: { label: 'Brand Blue', hex: '#1e40af', rgb: [30, 64, 175] },
};

export function loadPdfFooterSettings(): PdfFooterSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_PDF_FOOTER_SETTINGS };
  try {
    const raw = window.localStorage.getItem(PDF_FOOTER_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PDF_FOOTER_SETTINGS };
    const p = JSON.parse(raw);
    const validFormats: PageNumberFormat[] = ['page_x_of_y', 'x_of_y', 'x_slash_y', 'page_x'];
    const validAligns: FooterAlign[] = ['left', 'center', 'right'];
    const validColors: FooterTextColor[] = ['muted', 'slate', 'dark', 'blue'];

    return {
      enabled: typeof p?.enabled === 'boolean' ? p.enabled : DEFAULT_PDF_FOOTER_SETTINGS.enabled,
      showOnA4Documents:
        typeof p?.showOnA4Documents === 'boolean'
          ? p.showOnA4Documents
          : DEFAULT_PDF_FOOTER_SETTINGS.showOnA4Documents,
      showOnLabelSheets:
        typeof p?.showOnLabelSheets === 'boolean'
          ? p.showOnLabelSheets
          : DEFAULT_PDF_FOOTER_SETTINGS.showOnLabelSheets,
      showOnThermalReceipts:
        typeof p?.showOnThermalReceipts === 'boolean'
          ? p.showOnThermalReceipts
          : DEFAULT_PDF_FOOTER_SETTINGS.showOnThermalReceipts,
      showDividerLine:
        typeof p?.showDividerLine === 'boolean'
          ? p.showDividerLine
          : DEFAULT_PDF_FOOTER_SETTINGS.showDividerLine,
      showPageNumbers:
        typeof p?.showPageNumbers === 'boolean'
          ? p.showPageNumbers
          : DEFAULT_PDF_FOOTER_SETTINGS.showPageNumbers,
      pageNumberFormat: validFormats.includes(p?.pageNumberFormat)
        ? p.pageNumberFormat
        : DEFAULT_PDF_FOOTER_SETTINGS.pageNumberFormat,
      pageNumberAlign: validAligns.includes(p?.pageNumberAlign)
        ? p.pageNumberAlign
        : DEFAULT_PDF_FOOTER_SETTINGS.pageNumberAlign,
      skipPageNumberOnSinglePage:
        typeof p?.skipPageNumberOnSinglePage === 'boolean'
          ? p.skipPageNumberOnSinglePage
          : DEFAULT_PDF_FOOTER_SETTINGS.skipPageNumberOnSinglePage,
      showStoreContact:
        typeof p?.showStoreContact === 'boolean'
          ? p.showStoreContact
          : DEFAULT_PDF_FOOTER_SETTINGS.showStoreContact,
      showDocumentRef:
        typeof p?.showDocumentRef === 'boolean'
          ? p.showDocumentRef
          : DEFAULT_PDF_FOOTER_SETTINGS.showDocumentRef,
      showGeneratedDate:
        typeof p?.showGeneratedDate === 'boolean'
          ? p.showGeneratedDate
          : DEFAULT_PDF_FOOTER_SETTINGS.showGeneratedDate,
      customText: typeof p?.customText === 'string' ? p.customText : '',
      footerTag: typeof p?.footerTag === 'string' ? p.footerTag : '',
      fontSizePt:
        typeof p?.fontSizePt === 'number' && p.fontSizePt >= 6 && p.fontSizePt <= 10
          ? p.fontSizePt
          : DEFAULT_PDF_FOOTER_SETTINGS.fontSizePt,
      textColor: validColors.includes(p?.textColor)
        ? p.textColor
        : DEFAULT_PDF_FOOTER_SETTINGS.textColor,
      bottomMarginMm:
        typeof p?.bottomMarginMm === 'number' && p.bottomMarginMm >= 2 && p.bottomMarginMm <= 14
          ? p.bottomMarginMm
          : DEFAULT_PDF_FOOTER_SETTINGS.bottomMarginMm,
    };
  } catch {
    return { ...DEFAULT_PDF_FOOTER_SETTINGS };
  }
}

export function savePdfFooterSettings(next: PdfFooterSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PDF_FOOTER_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export function formatPageNumberLabel(
  page: number,
  totalPages: number,
  format: PageNumberFormat,
): string {
  switch (format) {
    case 'x_of_y':
      return `${page} of ${totalPages}`;
    case 'x_slash_y':
      return `${page} / ${totalPages}`;
    case 'page_x':
      return `Page ${page}`;
    case 'page_x_of_y':
    default:
      return `Page ${page} of ${totalPages}`;
  }
}

function formatFooterTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface FooterTextContext {
  settings: Partial<StoreSettings>;
  docRef?: string;
  docTitle?: string;
  kind: 'a4' | 'label' | 'thermal';
  date?: Date;
}

export function resolveFooterPlaceholderText(
  template: string,
  ctx: FooterTextContext,
  page: number,
  totalPages: number,
): string {
  const dateObj = ctx.date ?? new Date();
  const dateStr = dateObj.toLocaleDateString('en-GB');
  const timeStr = dateObj.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return template
    .replace(/\{store\}/gi, ctx.settings.storeName || '')
    .replace(/\{phone\}/gi, ctx.settings.storePhone || '')
    .replace(/\{email\}/gi, ctx.settings.storeEmail || '')
    .replace(/\{website\}/gi, ctx.settings.website || '')
    .replace(/\{docNo\}/gi, ctx.docRef || '')
    .replace(/\{docTitle\}/gi, ctx.docTitle || '')
    .replace(/\{date\}/gi, dateStr)
    .replace(/\{time\}/gi, timeStr)
    .replace(/\{page\}/gi, String(page))
    .replace(/\{total\}/gi, String(totalPages))
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function shouldApplyFooter(
  prefs: PdfFooterSettings,
  kind: 'a4' | 'label' | 'thermal',
): boolean {
  if (!prefs.enabled) return false;
  if (kind === 'a4') return prefs.showOnA4Documents;
  if (kind === 'label') return prefs.showOnLabelSheets;
  return prefs.showOnThermalReceipts;
}

/** How many mm to reserve at the bottom of an A4/Letter page so content never overlaps the footer. */
export function getReservedFooterHeightMm(
  prefs: PdfFooterSettings,
  kind: 'a4' | 'label' | 'thermal',
): number {
  if (!shouldApplyFooter(prefs, kind)) return 0;
  if (kind === 'thermal') return 7;
  return Math.max(8, prefs.bottomMarginMm + prefs.fontSizePt * 0.55 + (prefs.showDividerLine ? 3.5 : 1.5));
}

function fitTextWidth(pdf: jsPDF, text: string, maxW: number): string {
  const clean = text.trim();
  if (!clean || maxW <= 2) return '';
  if (pdf.getTextWidth(clean) <= maxW) return clean;
  let lo = 0;
  let hi = clean.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (pdf.getTextWidth(`${clean.slice(0, mid)}…`) <= maxW) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }
  return lo > 1 ? `${clean.slice(0, lo)}…` : '';
}

export function buildFooterSlots(
  prefs: PdfFooterSettings,
  ctx: FooterTextContext,
  page: number,
  totalPages: number,
): { left: string; center: string; right: string } {
  const showPageNum =
    prefs.showPageNumbers && !(prefs.skipPageNumberOnSinglePage && totalPages <= 1);
  const pageText = showPageNum
    ? formatPageNumberLabel(page, totalPages, prefs.pageNumberFormat)
    : '';

  const infoParts: string[] = [];
  if (prefs.customText.trim()) {
    const resolved = resolveFooterPlaceholderText(prefs.customText, ctx, page, totalPages);
    if (resolved) infoParts.push(resolved);
  } else if (prefs.showStoreContact) {
    const contact =
      ctx.kind === 'thermal'
        ? ctx.settings.storeName || ctx.settings.storePhone || ''
        : [ctx.settings.storeName, ctx.settings.storePhone, ctx.settings.website || ctx.settings.storeEmail]
            .filter(Boolean)
            .join(' · ');
    if (contact) infoParts.push(contact);
  }

  if (prefs.showDocumentRef && ctx.docRef) {
    infoParts.push(ctx.docRef);
  }
  if (prefs.showGeneratedDate && ctx.kind !== 'thermal') {
    infoParts.push(formatFooterTimestamp(ctx.date));
  }

  const infoText = infoParts.join('  ·  ');
  const tagText = prefs.footerTag.trim()
    ? resolveFooterPlaceholderText(prefs.footerTag, ctx, page, totalPages)
    : '';

  let left = '';
  let center = '';
  let right = '';

  if (prefs.pageNumberAlign === 'right') {
    right = pageText;
    left = infoText;
    center = tagText;
  } else if (prefs.pageNumberAlign === 'left') {
    left = pageText;
    right = infoText;
    center = tagText;
  } else {
    center = pageText;
    left = infoText;
    right = tagText;
  }

  return { left, center, right };
}

/**
 * Stamps consistent footer text, optional divider line, document reference, timestamp,
 * and `Page X of Y` numbering across every page in a generated jsPDF document.
 */
export function applyPdfFooterToDocument(
  pdf: jsPDF,
  ctx: FooterTextContext,
  prefsOverride?: PdfFooterSettings,
): void {
  const prefs = prefsOverride ?? loadPdfFooterSettings();
  if (!shouldApplyFooter(prefs, ctx.kind)) return;

  const totalPages = pdf.getNumberOfPages();
  if (totalPages <= 0) return;

  const colorRgb = FOOTER_COLOR_MAP[prefs.textColor]?.rgb ?? FOOTER_COLOR_MAP.muted.rgb;
  const fontSize = ctx.kind === 'thermal' ? Math.min(6.5, prefs.fontSizePt) : prefs.fontSizePt;
  const now = ctx.date ?? new Date();

  for (let page = 1; page <= totalPages; page++) {
    pdf.setPage(page);
    const pageW = pdf.internal.pageSize.getWidth();
    const pageH = pdf.internal.pageSize.getHeight();
    const marginX = ctx.kind === 'thermal' ? 2.5 : 8;
    const contentW = pageW - marginX * 2;
    const baselineY =
      ctx.kind === 'thermal'
        ? pageH - 2.2
        : Math.max(12, pageH - prefs.bottomMarginMm);

    const slots = buildFooterSlots(prefs, { ...ctx, date: now }, page, totalPages);
    if (!slots.left && !slots.center && !slots.right) continue;

    if (prefs.showDividerLine) {
      const lineY = baselineY - (ctx.kind === 'thermal' ? 2.8 : Math.max(3.2, fontSize * 0.48));
      pdf.setDrawColor(203, 213, 225);
      pdf.setLineWidth(ctx.kind === 'thermal' ? 0.15 : 0.2);
      pdf.line(marginX, lineY, pageW - marginX, lineY);
    }

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(fontSize);
    pdf.setTextColor(...colorRgb);

    if (ctx.kind === 'thermal') {
      const combined = [slots.left || slots.center, slots.right]
        .filter((s, i, arr) => s && arr.indexOf(s) === i)
        .join(' · ');
      const fitted = fitTextWidth(pdf, combined, contentW);
      if (fitted) {
        pdf.text(fitted, pageW / 2, baselineY, { align: 'center' });
      }
      continue;
    }

    // Reserve non-overlapping horizontal budgets for left / center / right slots
    const hasLeft = Boolean(slots.left);
    const hasCenter = Boolean(slots.center);
    const hasRight = Boolean(slots.right);

    if (hasCenter && hasLeft && hasRight) {
      const sideMax = contentW * 0.36;
      const centerMax = contentW * 0.26;
      pdf.text(fitTextWidth(pdf, slots.left, sideMax), marginX, baselineY, { align: 'left' });
      pdf.text(fitTextWidth(pdf, slots.center, centerMax), pageW / 2, baselineY, { align: 'center' });
      pdf.text(fitTextWidth(pdf, slots.right, sideMax), pageW - marginX, baselineY, { align: 'right' });
    } else if (hasLeft && hasRight) {
      const rightW = Math.min(contentW * 0.4, pdf.getTextWidth(slots.right) + 2);
      const leftMax = Math.max(10, contentW - rightW - 4);
      pdf.text(fitTextWidth(pdf, slots.left, leftMax), marginX, baselineY, { align: 'left' });
      pdf.text(fitTextWidth(pdf, slots.right, rightW + 2), pageW - marginX, baselineY, { align: 'right' });
    } else if (hasLeft && hasCenter) {
      pdf.text(fitTextWidth(pdf, slots.left, contentW * 0.45), marginX, baselineY, { align: 'left' });
      pdf.text(fitTextWidth(pdf, slots.center, contentW * 0.45), pageW / 2, baselineY, { align: 'center' });
    } else if (hasRight && hasCenter) {
      pdf.text(fitTextWidth(pdf, slots.center, contentW * 0.45), pageW / 2, baselineY, { align: 'center' });
      pdf.text(fitTextWidth(pdf, slots.right, contentW * 0.45), pageW - marginX, baselineY, { align: 'right' });
    } else if (hasCenter) {
      pdf.text(fitTextWidth(pdf, slots.center, contentW), pageW / 2, baselineY, { align: 'center' });
    } else if (hasRight) {
      pdf.text(fitTextWidth(pdf, slots.right, contentW), pageW - marginX, baselineY, { align: 'right' });
    } else if (hasLeft) {
      pdf.text(fitTextWidth(pdf, slots.left, contentW), marginX, baselineY, { align: 'left' });
    }
  }
}

function escapeCssContent(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/[\r\n]+/g, ' ');
}

/**
 * Generates CSS Paged Media `@page` margin-box rules for native browser Print / Save PDF
 * so printed A4/Letter documents also include `Page 1 of N` and footer text in modern browsers.
 */
export function buildPrintPageFooterCss(
  prefs: PdfFooterSettings,
  ctx: FooterTextContext,
): string {
  if (!shouldApplyFooter(prefs, ctx.kind) || ctx.kind === 'thermal') return '';

  const colorHex = FOOTER_COLOR_MAP[prefs.textColor]?.hex ?? '#64748b';
  const fontSize = `${prefs.fontSizePt}pt`;
  const borderTop = prefs.showDividerLine ? 'border-top: 0.5pt solid #cbd5e1; padding-top: 2mm;' : '';

  const infoParts: string[] = [];
  if (prefs.customText.trim()) {
    const resolved = resolveFooterPlaceholderText(prefs.customText, ctx, 1, 1);
    if (resolved) infoParts.push(resolved);
  } else if (prefs.showStoreContact) {
    const contact = [ctx.settings.storeName, ctx.settings.storePhone]
      .filter(Boolean)
      .join(' · ');
    if (contact) infoParts.push(contact);
  }
  if (prefs.showDocumentRef && ctx.docRef) infoParts.push(ctx.docRef);
  if (prefs.showGeneratedDate) infoParts.push(formatFooterTimestamp(ctx.date));
  const infoCss = `"${escapeCssContent(infoParts.join(' · '))}"`;

  const tagCss = prefs.footerTag.trim()
    ? `"${escapeCssContent(resolveFooterPlaceholderText(prefs.footerTag, ctx, 1, 1))}"`
    : '""';

  let pageCss = '""';
  if (prefs.showPageNumbers) {
    switch (prefs.pageNumberFormat) {
      case 'x_of_y':
        pageCss = 'counter(page) " of " counter(pages)';
        break;
      case 'x_slash_y':
        pageCss = 'counter(page) " / " counter(pages)';
        break;
      case 'page_x':
        pageCss = '"Page " counter(page)';
        break;
      case 'page_x_of_y':
      default:
        pageCss = '"Page " counter(page) " of " counter(pages)';
        break;
    }
  }

  let leftCss = infoCss;
  let centerCss = tagCss;
  let rightCss = pageCss;
  if (prefs.pageNumberAlign === 'left') {
    leftCss = pageCss;
    centerCss = tagCss;
    rightCss = infoCss;
  } else if (prefs.pageNumberAlign === 'center') {
    leftCss = infoCss;
    centerCss = pageCss;
    rightCss = tagCss;
  }

  const shared = `font-family: "DM Sans", system-ui, sans-serif; font-size: ${fontSize}; color: ${colorHex}; vertical-align: top; ${borderTop}`;
  return `
    @bottom-left { content: ${leftCss}; ${shared} text-align: left; }
    @bottom-center { content: ${centerCss}; ${shared} text-align: center; }
    @bottom-right { content: ${rightCss}; ${shared} text-align: right; }
  `;
}
