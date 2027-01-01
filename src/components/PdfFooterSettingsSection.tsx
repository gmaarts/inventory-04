import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  FileText,
  RotateCcw,
} from 'lucide-react';
import type { StoreSettings } from '../types';
import {
  buildFooterSlots,
  DEFAULT_PDF_FOOTER_SETTINGS,
  FOOTER_COLOR_MAP,
  loadPdfFooterSettings,
  savePdfFooterSettings,
  type FooterAlign,
  type FooterTextColor,
  type PageNumberFormat,
  type PdfFooterSettings,
} from '../lib/pdfFooter';

interface PdfFooterSettingsSectionProps {
  settings: StoreSettings;
}

const FORMAT_OPTIONS: Array<{ value: PageNumberFormat; label: string; sample: string }> = [
  { value: 'page_x_of_y', label: 'Page X of Y', sample: 'Page 1 of 6' },
  { value: 'x_of_y', label: 'X of Y', sample: '1 of 6' },
  { value: 'x_slash_y', label: 'X / Y', sample: '1 / 6' },
  { value: 'page_x', label: 'Page X only', sample: 'Page 1' },
];

const PLACEHOLDERS = [
  '{store}',
  '{phone}',
  '{email}',
  '{website}',
  '{docNo}',
  '{date}',
  '{time}',
];

export function PdfFooterSettingsSection({ settings }: PdfFooterSettingsSectionProps) {
  const [prefs, setPrefs] = useState<PdfFooterSettings>(() => loadPdfFooterSettings());
  const [savedFlash, setSavedFlash] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const patchPrefs = useCallback((partial: Partial<PdfFooterSettings>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...partial };
      savePdfFooterSettings(next);
      return next;
    });
    setSavedFlash(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setSavedFlash(false), 1500);
  }, []);

  const appendPlaceholder = (token: string) => {
    const current = prefs.customText;
    const spacer = current && !current.endsWith(' ') ? ' · ' : '';
    patchPrefs({ customText: `${current}${spacer}${token}` });
  };

  const handleReset = () => {
    const fresh = { ...DEFAULT_PDF_FOOTER_SETTINGS };
    setPrefs(fresh);
    savePdfFooterSettings(fresh);
    setSavedFlash(true);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setSavedFlash(false), 1500);
  };

  const previewSlots = buildFooterSlots(
    prefs,
    {
      settings,
      docRef: 'INV-2027-0042',
      docTitle: 'Tax Invoice',
      kind: 'a4',
    },
    1,
    6,
  );
  const previewColor = FOOTER_COLOR_MAP[prefs.textColor]?.hex ?? '#64748b';

  return (
    <div className="space-y-3.5 text-xs">
      {/* Master Toggle */}
      <div
        className={`border rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3 transition-colors ${
          prefs.enabled ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-300'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2 font-display font-semibold text-slate-900">
            <FileText className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Enable PDF Footer &amp; Page Numbers</span>
            {savedFlash && (
              <span className="text-[11px] text-emerald-700 font-medium inline-flex items-center gap-1">
                <Check className="w-3 h-3" />
                <span>Saved</span>
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-600 max-w-2xl">
            Adds a clean footer with page numbers (e.g. <strong>Page 1 of 6</strong>), document
            reference, store contact, and print timestamp on generated PDFs and A4/Letter prints.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="h-7 px-2.5 border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Defaults</span>
          </button>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <span className="text-[11px] font-medium text-slate-700">
              {prefs.enabled ? 'On' : 'Off'}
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
      </div>

      {/* Live Preview of Page Bottom */}
      <div className="border border-slate-200 rounded-lg bg-slate-100 p-3 space-y-1.5">
        <div className="flex items-center justify-between text-[10px] font-medium text-slate-500 uppercase tracking-wide">
          <span>Live Footer Preview (Page 1 of 6)</span>
          <span>{prefs.bottomMarginMm}mm bottom margin · {prefs.fontSizePt}pt</span>
        </div>
        <div className="bg-white border border-slate-200 rounded-md shadow-xs px-5 pt-5 pb-3 space-y-3">
          <div className="space-y-1.5 opacity-35">
            <div className="h-2 w-2/3 bg-slate-300 rounded" />
            <div className="h-2 w-1/2 bg-slate-200 rounded" />
            <div className="h-2 w-4/5 bg-slate-200 rounded" />
          </div>
          {prefs.enabled ? (
            <div
              className={prefs.showDividerLine ? 'border-t border-slate-300 pt-2' : 'pt-1'}
              style={{
                color: previewColor,
                fontSize: `${Math.max(8, prefs.fontSizePt * 1.25)}px`,
                paddingBottom: `${Math.max(0, prefs.bottomMarginMm - 4)}px`,
              }}
            >
              <div className="grid grid-cols-12 gap-2 items-baseline">
                <div className="col-span-5 text-left truncate">{previewSlots.left}</div>
                <div className="col-span-3 text-center truncate">{previewSlots.center}</div>
                <div className="col-span-4 text-right truncate">{previewSlots.right}</div>
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-slate-400 italic text-center pt-1">
              PDF footer is turned off
            </div>
          )}
        </div>
      </div>

      {/* Main Controls Grid */}
      <div
        className={`grid grid-cols-1 lg:grid-cols-12 gap-3.5 ${
          prefs.enabled ? '' : 'opacity-50 pointer-events-none'
        }`}
      >
        {/* Left column: Page Numbering + Document Scope */}
        <div className="lg:col-span-6 space-y-3.5">
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
              <div className="font-display font-semibold text-slate-900">Page Numbering</div>
              <div className="text-[11px] text-slate-500">
                Choose format and placement across multi-page documents.
              </div>
            </div>
            <div className="p-3.5 space-y-3 text-[11px]">
              <label className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="font-medium text-slate-900">Show page numbers</span>
                <input
                  type="checkbox"
                  checked={prefs.showPageNumbers}
                  onChange={(e) => patchPrefs({ showPageNumbers: e.target.checked })}
                />
              </label>

              <div className={prefs.showPageNumbers ? 'space-y-3' : 'space-y-3 opacity-50 pointer-events-none'}>
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-1">
                    Format
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FORMAT_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => patchPrefs({ pageNumberFormat: opt.value })}
                        className={`px-2.5 py-1.5 rounded border text-left cursor-pointer transition-colors ${
                          prefs.pageNumberFormat === opt.value
                            ? 'border-blue-600 bg-blue-50 text-blue-900'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="font-semibold">{opt.sample}</div>
                        <div className="text-[10px] text-slate-500">{opt.label}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-1">
                    Alignment
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { value: 'left', label: 'Left', Icon: AlignLeft },
                        { value: 'center', label: 'Center', Icon: AlignCenter },
                        { value: 'right', label: 'Right', Icon: AlignRight },
                      ] as Array<{ value: FooterAlign; label: string; Icon: typeof AlignLeft }>
                    ).map(({ value, label, Icon }) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => patchPrefs({ pageNumberAlign: value })}
                        className={`h-8 px-2 rounded border text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          prefs.pageNumberAlign === value
                            ? 'border-blue-600 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={prefs.skipPageNumberOnSinglePage}
                    onChange={(e) => patchPrefs({ skipPageNumberOnSinglePage: e.target.checked })}
                  />
                  <div>
                    <div className="font-medium text-slate-800">Hide on 1-page PDFs</div>
                    <div className="text-[10px] text-slate-500">
                      Only prints page numbers when a document has 2 or more pages.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
              <div className="font-display font-semibold text-slate-900">Apply Footer To</div>
              <div className="text-[11px] text-slate-500">
                Control which document types display this footer.
              </div>
            </div>
            <div className="p-3.5 space-y-2.5 text-[11px]">
              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={prefs.showOnA4Documents}
                  onChange={(e) => patchPrefs({ showOnA4Documents: e.target.checked })}
                />
                <div>
                  <div className="font-medium text-slate-900">A4 / Letter Documents</div>
                  <div className="text-[10px] text-slate-500">
                    Invoices, quotations, delivery/credit notes, A4 tax receipts, job cards &amp;
                    summary reports.
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={prefs.showOnLabelSheets}
                  onChange={(e) => patchPrefs({ showOnLabelSheets: e.target.checked })}
                />
                <div>
                  <div className="font-medium text-slate-900">Barcode Label Sheets</div>
                  <div className="text-[10px] text-slate-500">
                    Multi-sticker A4 / Letter sheets (automatically skipped on single thermal
                    stickers).
                  </div>
                </div>
              </label>

              <label className="flex items-start gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5"
                  checked={prefs.showOnThermalReceipts}
                  onChange={(e) => patchPrefs({ showOnThermalReceipts: e.target.checked })}
                />
                <div>
                  <div className="font-medium text-slate-900">Thermal Receipt PDFs (58/80mm)</div>
                  <div className="text-[10px] text-slate-500">
                    Adds a compact centered reference &amp; page line at the bottom of exported
                    receipt PDFs.
                  </div>
                </div>
              </label>
            </div>
          </div>
        </div>

        {/* Right column: Content + Appearance */}
        <div className="lg:col-span-6 space-y-3.5">
          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
              <div className="font-display font-semibold text-slate-900">Footer Content</div>
              <div className="text-[11px] text-slate-500">
                Customize metadata, contact info, divider rule, and labels.
              </div>
            </div>
            <div className="p-3.5 space-y-3 text-[11px]">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.showDividerLine}
                    onChange={(e) => patchPrefs({ showDividerLine: e.target.checked })}
                  />
                  <span>Top divider line</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.showStoreContact}
                    onChange={(e) => patchPrefs({ showStoreContact: e.target.checked })}
                  />
                  <span>Store name &amp; contact</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.showDocumentRef}
                    onChange={(e) => patchPrefs({ showDocumentRef: e.target.checked })}
                  />
                  <span>Document / Receipt #</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prefs.showGeneratedDate}
                    onChange={(e) => patchPrefs({ showGeneratedDate: e.target.checked })}
                  />
                  <span>Generated date &amp; time</span>
                </label>
              </div>

              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-1">
                  Custom Footer Text (optional — replaces store contact)
                </label>
                <input
                  type="text"
                  value={prefs.customText}
                  onChange={(e) => patchPrefs({ customText: e.target.value })}
                  placeholder="e.g. {store} · {phone} · Thank you for your business"
                  className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded text-[11px]"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {PLACEHOLDERS.map((tok) => (
                    <button
                      key={tok}
                      type="button"
                      onClick={() => appendPlaceholder(tok)}
                      className="px-1.5 py-0.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-mono text-[10px] cursor-pointer"
                    >
                      {tok}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-1">
                  Center / Secondary Tag (optional)
                </label>
                <input
                  type="text"
                  value={prefs.footerTag}
                  onChange={(e) => patchPrefs({ footerTag: e.target.value })}
                  placeholder="e.g. Computer Generated · Original Copy"
                  className="w-full h-8 px-2.5 bg-white border border-slate-200 rounded text-[11px]"
                />
              </div>
            </div>
          </div>

          <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
            <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200">
              <div className="font-display font-semibold text-slate-900">Appearance &amp; Spacing</div>
              <div className="text-[11px] text-slate-500">
                Adjust footer typography size, ink color, and bottom margin.
              </div>
            </div>
            <div className="p-3.5 space-y-3 text-[11px]">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-1">
                    Font Size ({prefs.fontSizePt}pt)
                  </label>
                  <input
                    type="range"
                    min={6}
                    max={9.5}
                    step={0.5}
                    value={prefs.fontSizePt}
                    onChange={(e) => patchPrefs({ fontSizePt: Number(e.target.value) })}
                    className="w-full accent-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-medium text-slate-600 mb-1">
                    Bottom Margin ({prefs.bottomMarginMm}mm)
                  </label>
                  <input
                    type="range"
                    min={3}
                    max={12}
                    step={0.5}
                    value={prefs.bottomMarginMm}
                    onChange={(e) => patchPrefs({ bottomMarginMm: Number(e.target.value) })}
                    className="w-full accent-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-medium text-slate-600 mb-1.5">
                  Footer Text Color
                </label>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(FOOTER_COLOR_MAP) as FooterTextColor[]).map((colorKey) => {
                    const meta = FOOTER_COLOR_MAP[colorKey];
                    const active = prefs.textColor === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() => patchPrefs({ textColor: colorKey })}
                        className={`h-7 px-2.5 rounded border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-900'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-slate-300"
                          style={{ backgroundColor: meta.hex }}
                        />
                        <span>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
