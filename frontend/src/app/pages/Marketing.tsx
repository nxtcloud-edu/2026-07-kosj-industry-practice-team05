import { type FormEvent, type ReactNode, useState } from "react";
import { useSearchParams } from "react-router";
import {
  AlertCircle,
  AlertTriangle,
  Check,
  Clipboard,
  Info,
  LoaderCircle,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";

import {
  generateMarketingContent,
  inspectMarketingContentSafety,
  type MarketingContents,
  type MarketingGenerateResponse,
  type MarketingSafetyResult,
} from "../lib/api";

type FormState = {
  storeName: string;
  businessType: string;
  representativeItems: string;
  targetCustomers: string;
  tone: string;
  eventInfo: string;
  commercialArea: string;
  commercialAreaReason: string;
  tourismTarget: string;
  tourismReason: string;
  tourismIdea: string;
};

type ContentKey = keyof MarketingContents;

const REQUIRED_FIELDS: Array<keyof FormState> = [
  "storeName",
  "businessType",
  "representativeItems",
  "targetCustomers",
  "tone",
];

const CONTENT_SECTIONS: Array<{
  key: ContentKey;
  title: string;
  description: string;
  rows: number;
}> = [
  {
    key: "storeIntroduction",
    title: "매장 소개 문구",
    description: "소개 페이지, 지도 서비스, 전단 등에 활용할 수 있는 초안입니다.",
    rows: 5,
  },
  {
    key: "snsPost",
    title: "SNS 게시글",
    description: "인스타그램이나 블로그에 맞게 수정해서 사용해보세요.",
    rows: 7,
  },
  {
    key: "eventCoupon",
    title: "이벤트·쿠폰 문구",
    description: "할인 조건과 기간은 게시 전에 한 번 더 확인해주세요.",
    rows: 5,
  },
  {
    key: "touristPromotion",
    title: "관광객 대상 홍보 문구",
    description: "입력한 관광 연계 대상을 반영한 방문 유도 초안입니다.",
    rows: 5,
  },
  {
    key: "creationReason",
    title: "콘텐츠 생성 이유",
    description: "어떤 입력이 문구에 반영됐는지 쉽게 설명합니다.",
    rows: 6,
  },
];

const INPUT_CLASS =
  "mt-2 w-full min-w-0 rounded-xl border border-[#CDD5D0] bg-white px-4 py-3 text-[#17211D] outline-none transition focus:border-[#2F7565] focus:ring-2 focus:ring-[#2F7565]/15";

function getFriendlyError(error: unknown) {
  if (error instanceof Error && /(입력|자 이하|형식|필요)/.test(error.message)) {
    return error.message;
  }
  return "콘텐츠를 만들지 못했습니다. 입력값을 확인한 뒤 잠시 후 다시 시도해주세요.";
}

function getInspectionError(error: unknown) {
  if (error instanceof Error && /(입력|자 이하|형식|필요)/.test(error.message)) {
    return error.message;
  }
  return "위험 표현 검사를 완료하지 못했습니다. 잠시 후 다시 검사해주세요.";
}

type TextSelectionState =
  | {
      element: HTMLInputElement | HTMLTextAreaElement;
      start: number | null;
      end: number | null;
      direction: "forward" | "backward" | "none" | null;
    }
  | null;

function getActiveTextSelection(): TextSelectionState {
  const element = document.activeElement;
  if (!(element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
    return null;
  }

  return {
    element,
    start: element.selectionStart,
    end: element.selectionEnd,
    direction: element.selectionDirection,
  };
}

function restoreFocusAndSelection(
  activeElement: Element | null,
  textSelection: TextSelectionState,
  ranges: Range[],
) {
  if (textSelection && document.contains(textSelection.element)) {
    textSelection.element.focus({ preventScroll: true });
    if (textSelection.start !== null && textSelection.end !== null) {
      textSelection.element.setSelectionRange(
        textSelection.start,
        textSelection.end,
        textSelection.direction || "none",
      );
    }
    return;
  }

  if (activeElement instanceof HTMLElement && document.contains(activeElement)) {
    activeElement.focus({ preventScroll: true });
  }

  const selection = document.getSelection();
  if (selection && ranges.length > 0) {
    selection.removeAllRanges();
    ranges.forEach((range) => selection.addRange(range));
  }
}

function copyWithExecCommand(text: string) {
  const activeElement = document.activeElement;
  const textSelection = getActiveTextSelection();
  const selection = document.getSelection();
  const ranges = selection
    ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange())
    : [];

  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  textarea.setAttribute("aria-hidden", "true");
  textarea.setAttribute("readonly", "");
  textarea.tabIndex = -1;
  document.body.appendChild(textarea);
  textarea.select();
  try {
    return document.execCommand("copy");
  } finally {
    document.body.removeChild(textarea);
    restoreFocusAndSelection(activeElement, textSelection, ranges);
  }
}

export async function copyToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {
      // Some browsers expose Clipboard API but reject it outside allowed contexts.
    }
  }

  if (!copyWithExecCommand(text)) {
    throw new Error("clipboard copy was rejected");
  }
}

export default function Marketing() {
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState<FormState>(() => ({
    storeName: "",
    businessType: searchParams.get("businessType") || "",
    representativeItems: "",
    targetCustomers: "",
    tone: "친근하고 따뜻한 말투",
    eventInfo: "",
    commercialArea: searchParams.get("area") || "",
    commercialAreaReason: searchParams.get("areaReason") || "",
    tourismTarget: searchParams.get("tourismTarget") || "",
    tourismReason: searchParams.get("tourismReason") || "",
    tourismIdea: searchParams.get("tourismIdea") || "",
  }));
  const [result, setResult] = useState<MarketingGenerateResponse | null>(null);
  const [contents, setContents] = useState<MarketingContents | null>(null);
  const [safety, setSafety] = useState<MarketingSafetyResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isInspecting, setIsInspecting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [inspectionError, setInspectionError] = useState("");
  const [copiedKey, setCopiedKey] = useState<ContentKey | null>(null);
  const [hasInputChanges, setHasInputChanges] = useState(false);
  const [hasContentChanges, setHasContentChanges] = useState(false);

  const canSubmit = REQUIRED_FIELDS.every((field) => form[field].trim());

  const updateField = (field: keyof FormState, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "commercialArea" ? { commercialAreaReason: "" } : {}),
      ...(field === "tourismTarget" ? { tourismReason: "", tourismIdea: "" } : {}),
    }));
    if (result) {
      setHasInputChanges(true);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit || isLoading) return;

    setIsLoading(true);
    setErrorMessage("");
    setCopiedKey(null);

    try {
      const response = await generateMarketingContent({
        storeName: form.storeName.trim(),
        businessType: form.businessType.trim(),
        representativeItems: form.representativeItems.trim(),
        targetCustomers: form.targetCustomers.trim(),
        tone: form.tone.trim(),
        eventInfo: form.eventInfo.trim() || undefined,
        commercialArea: form.commercialArea.trim()
          ? {
              name: form.commercialArea.trim(),
              recommendationReason: form.commercialAreaReason.trim() || undefined,
            }
          : undefined,
        tourismTarget: form.tourismTarget.trim()
          ? {
              name: form.tourismTarget.trim(),
              recommendationReason: form.tourismReason.trim() || undefined,
              characteristics: form.tourismIdea.trim()
                ? [`추천 홍보 아이디어: ${form.tourismIdea.trim()}`]
                : undefined,
            }
          : undefined,
      });
      setResult(response);
      setContents(response.contents);
      setSafety(response.safety);
      setHasInputChanges(false);
      setHasContentChanges(false);
      setInspectionError("");
    } catch (error) {
      setErrorMessage(getFriendlyError(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopy = async (key: ContentKey) => {
    if (!contents) return;
    try {
      await copyToClipboard(contents[key]);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? null : current)), 1800);
    } catch {
      setErrorMessage("복사하지 못했습니다. 문구를 직접 선택해 복사해주세요.");
    }
  };

  const updateContent = (key: ContentKey, value: string) => {
    setContents((current) => (current ? { ...current, [key]: value } : current));
    setSafety(null);
    setHasContentChanges(true);
    setInspectionError("");
  };

  const handleSafetyInspection = async () => {
    if (!contents || isInspecting) return;

    setIsInspecting(true);
    setInspectionError("");

    try {
      const nextSafety = await inspectMarketingContentSafety(contents);
      setSafety(nextSafety);
      setHasContentChanges(false);
    } catch (error) {
      setInspectionError(getInspectionError(error));
    } finally {
      setIsInspecting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F6F1] py-10 sm:py-14">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <section className="mb-8 overflow-hidden rounded-3xl bg-[#173F35] px-6 py-8 text-white sm:px-9 sm:py-10">
          <div className="flex max-w-3xl flex-col gap-4">
            <div className="inline-flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold text-[#FFF3D8]">
              <Sparkles className="h-4 w-4" />
              AI 마케팅 콘텐츠
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              가게 정보를 실제 홍보 문구로 바꿔보세요
            </h1>
            <p className="text-sm leading-7 text-white/80 sm:text-base">
              입력한 정보만 근거로 매장 소개, SNS, 이벤트, 관광객 대상 문구를 만듭니다.
              결과는 바로 수정하고 복사할 수 있으며, 과장 위험 표현도 함께 확인합니다.
            </p>
          </div>
        </section>

        <div className="grid min-w-0 grid-cols-1 gap-8 xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <section className="min-w-0 rounded-2xl border border-[#D9DED7] bg-white p-5 shadow-sm sm:p-7 xl:self-start">
            <div className="mb-6">
              <h2 className="flex items-center gap-2 text-2xl font-bold text-[#173F35]">
                <Megaphone className="h-6 w-6 text-[#C99728]" />
                가게 정보 입력
              </h2>
              <p className="mt-2 text-sm text-[#6B726D]">
                <span className="font-bold text-[#B44B3B]">*</span> 표시 항목을 모두 입력하면 생성 버튼이 활성화됩니다.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <Field label="가게명" required htmlFor="storeName">
                <input
                  id="storeName"
                  value={form.storeName}
                  onChange={(event) => updateField("storeName", event.target.value)}
                  className={INPUT_CLASS}
                  placeholder="예: 조치원 브루"
                  maxLength={80}
                  required
                />
              </Field>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field label="업종" required htmlFor="businessType">
                  <input
                    id="businessType"
                    value={form.businessType}
                    onChange={(event) => updateField("businessType", event.target.value)}
                    className={INPUT_CLASS}
                    placeholder="예: 카페·음료"
                    maxLength={80}
                    required
                  />
                </Field>
                <Field label="원하는 말투" required htmlFor="tone">
                  <select
                    id="tone"
                    value={form.tone}
                    onChange={(event) => updateField("tone", event.target.value)}
                    className={INPUT_CLASS}
                    required
                  >
                    <option>친근하고 따뜻한 말투</option>
                    <option>밝고 활기찬 말투</option>
                    <option>차분하고 신뢰감 있는 말투</option>
                    <option>간결하고 실용적인 말투</option>
                    <option>고급스럽고 정중한 말투</option>
                  </select>
                </Field>
              </div>

              <Field label="대표 메뉴 또는 상품" required htmlFor="representativeItems">
                <textarea
                  id="representativeItems"
                  value={form.representativeItems}
                  onChange={(event) => updateField("representativeItems", event.target.value)}
                  className={INPUT_CLASS}
                  placeholder="예: 아메리카노, 수제 쿠키"
                  rows={3}
                  maxLength={300}
                  required
                />
              </Field>

              <Field label="타깃 고객" required htmlFor="targetCustomers">
                <input
                  id="targetCustomers"
                  value={form.targetCustomers}
                  onChange={(event) => updateField("targetCustomers", event.target.value)}
                  className={INPUT_CLASS}
                  placeholder="예: 20대, 30대"
                  maxLength={200}
                  required
                />
              </Field>

              <Field label="이벤트 또는 할인 정보" htmlFor="eventInfo" optional>
                <textarea
                  id="eventInfo"
                  value={form.eventInfo}
                  onChange={(event) => updateField("eventInfo", event.target.value)}
                  className={INPUT_CLASS}
                  placeholder="예: 음료+쿠키 세트 10% 할인"
                  rows={3}
                  maxLength={300}
                />
              </Field>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <Field label="선택 상권 정보" htmlFor="commercialArea" optional>
                  <input
                    id="commercialArea"
                    value={form.commercialArea}
                    onChange={(event) => updateField("commercialArea", event.target.value)}
                    className={INPUT_CLASS}
                    placeholder="예: 조치원역 인근"
                    maxLength={120}
                  />
                </Field>
                <Field label="관광 연계 대상" htmlFor="tourismTarget" optional>
                  <input
                    id="tourismTarget"
                    value={form.tourismTarget}
                    onChange={(event) => updateField("tourismTarget", event.target.value)}
                    className={INPUT_CLASS}
                    placeholder="예: 조치원역 방문객"
                    maxLength={120}
                  />
                  {(form.tourismReason || form.tourismIdea) && (
                    <div className="mt-2 rounded-xl border border-[#D9DED7] bg-[#F7F6F1] p-3 text-xs leading-5 text-[#59635E]">
                      <p className="font-bold text-[#173F35]">관광 추천 카드에서 가져온 근거</p>
                      {form.tourismReason && <p className="mt-1">{form.tourismReason}</p>}
                      {form.tourismIdea && (
                        <p className="mt-1">
                          <span className="font-semibold">홍보 아이디어:</span> {form.tourismIdea}
                        </p>
                      )}
                    </div>
                  )}
                </Field>
              </div>

              {errorMessage && (
                <div role="alert" className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                  <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
                  <div>
                    <p className="font-bold">다시 확인해주세요.</p>
                    <p className="mt-1">{errorMessage}</p>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={!canSubmit || isLoading}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#173F35] px-5 py-3.5 font-bold text-white transition hover:bg-[#0f2c25] disabled:cursor-not-allowed disabled:bg-[#B8C0BC]"
              >
                {isLoading ? (
                  <>
                    <LoaderCircle className="h-5 w-5 animate-spin" /> 문구를 만들고 있어요
                  </>
                ) : (
                  <>
                    {result && hasInputChanges ? (
                      <RefreshCw className="h-5 w-5" />
                    ) : (
                      <Sparkles className="h-5 w-5" />
                    )}
                    {result && hasInputChanges
                      ? "변경한 입력으로 다시 생성"
                      : "마케팅 콘텐츠 생성"}
                  </>
                )}
              </button>
            </form>
          </section>

          <section className="min-w-0" aria-live="polite">
            {!contents || !result ? (
              <EmptyResult isLoading={isLoading} />
            ) : (
              <div className="space-y-5">
                {hasInputChanges && (
                  <div className="flex gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-5 text-sm text-amber-950">
                    <RefreshCw className="mt-0.5 h-5 w-5 shrink-0" />
                    <div>
                      <p className="font-bold">입력값 또는 말투가 변경되었습니다.</p>
                      <p className="mt-1 leading-6">
                        아래 결과는 이전 입력으로 만든 문구입니다. 왼쪽의
                        <strong> 변경한 입력으로 다시 생성</strong> 버튼을 눌러야 모든 콘텐츠에 반영됩니다.
                      </p>
                    </div>
                  </div>
                )}
                <div className="rounded-2xl border border-[#D9DED7] bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <h2 className="text-2xl font-bold text-[#173F35]">생성 결과</h2>
                      <p className="mt-2 text-sm leading-6 text-[#6B726D]">{result.notice}</p>
                    </div>
                    <span
                      className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${
                        result.usedFallback
                          ? "bg-[#FFF3D8] text-[#7A5710]"
                          : "bg-[#E8F3EF] text-[#173F35]"
                      }`}
                    >
                      {result.usedFallback ? <Info className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
                      {result.usedFallback ? "기본 템플릿" : `OpenAI · ${result.model || "AI"}`}
                    </span>
                  </div>
                </div>

                <SafetyPanel
                  safety={safety}
                  hasContentChanges={hasContentChanges}
                  isInspecting={isInspecting}
                  errorMessage={inspectionError}
                  onInspect={handleSafetyInspection}
                />

                {CONTENT_SECTIONS.map((section) => (
                  <article key={section.key} className="min-w-0 rounded-2xl border border-[#D9DED7] bg-white p-5 shadow-sm sm:p-6">
                    <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <h3 className="text-lg font-bold text-[#17211D]">{section.title}</h3>
                        <p className="mt-1 text-sm leading-5 text-[#6B726D]">{section.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopy(section.key)}
                        disabled={hasContentChanges}
                        title={
                          hasContentChanges
                            ? "수정한 문구를 다시 검사한 뒤 복사할 수 있습니다."
                            : undefined
                        }
                        className="inline-flex min-h-11 w-fit shrink-0 items-center gap-1.5 rounded-lg border border-[#CDD5D0] px-3 py-2 text-sm font-semibold text-[#173F35] transition hover:bg-[#F7F6F1] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {copiedKey === section.key ? <Check className="h-4 w-4" /> : <Clipboard className="h-4 w-4" />}
                        {copiedKey === section.key ? "복사됨" : "복사"}
                      </button>
                    </div>
                    <textarea
                      value={contents[section.key]}
                      onChange={(event) => updateContent(section.key, event.target.value)}
                      rows={section.rows}
                      maxLength={1600}
                      className="w-full min-w-0 resize-y rounded-xl border border-[#CDD5D0] bg-[#FCFCFA] px-4 py-3 text-sm leading-7 text-[#17211D] outline-none transition focus:border-[#2F7565] focus:bg-white focus:ring-2 focus:ring-[#2F7565]/15"
                      aria-label={`${section.title} 수정`}
                    />
                    <p className="mt-2 text-right text-xs text-[#8A918D]">
                      {contents[section.key].length.toLocaleString()} / 1,600자
                    </p>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  htmlFor,
  required = false,
  optional = false,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  optional?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={htmlFor} className="text-sm font-bold text-[#17211D]">
        {label} {required && <span className="text-[#B44B3B]">*</span>}
        {optional && <span className="ml-1 font-normal text-[#8A918D]">(선택)</span>}
      </label>
      {children}
    </div>
  );
}

function EmptyResult({ isLoading }: { isLoading: boolean }) {
  return (
    <div className="flex min-h-[420px] flex-col items-center justify-center rounded-2xl border border-dashed border-[#BFC8C3] bg-white p-7 text-center shadow-sm">
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#FFF3D8] text-[#C99728]">
        {isLoading ? <LoaderCircle className="h-8 w-8 animate-spin" /> : <Megaphone className="h-8 w-8" />}
      </div>
      <h2 className="mt-5 text-xl font-bold text-[#173F35]">
        {isLoading ? "입력 정보를 바탕으로 초안을 만드는 중입니다" : "생성된 문구가 여기에 표시됩니다"}
      </h2>
      <p className="mt-3 max-w-md text-sm leading-6 text-[#6B726D]">
        {isLoading
          ? "잠시만 기다려주세요. AI 연결에 실패해도 기본 템플릿 결과를 보여드립니다."
          : "왼쪽의 필수 정보를 입력한 뒤 생성 버튼을 눌러주세요. API 키가 없어도 기본 문구를 만들 수 있습니다."}
      </p>
    </div>
  );
}

function SafetyPanel({
  safety,
  hasContentChanges,
  isInspecting,
  errorMessage,
  onInspect,
}: {
  safety: MarketingSafetyResult | null;
  hasContentChanges: boolean;
  isInspecting: boolean;
  errorMessage: string;
  onInspect: () => void;
}) {
  const needsInspection = !safety || hasContentChanges;
  const hasRisk = Boolean(safety?.hasRisk);
  const autoCorrections = safety?.autoCorrections || [];
  const wasAutoCorrected = autoCorrections.length > 0;

  return (
    <section
      className={`min-w-0 rounded-2xl border p-5 ${
        needsInspection
          ? "border-sky-200 bg-sky-50 text-sky-950"
          : hasRisk
            ? "border-amber-300 bg-amber-50 text-amber-950"
            : wasAutoCorrected
              ? "border-amber-300 bg-amber-50 text-amber-950"
            : "border-emerald-200 bg-emerald-50 text-emerald-900"
      }`}
      aria-live="polite"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex gap-3">
            {needsInspection ? (
              <Info className="mt-0.5 h-5 w-5 shrink-0" />
            ) : hasRisk || wasAutoCorrected ? (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            ) : (
              <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0" />
            )}
            <div className="min-w-0">
              <p className="font-bold">
                {needsInspection
                  ? "문구를 수정했습니다. 게시 전 다시 검사해주세요."
                  : hasRisk
                    ? "허위·과장으로 오해될 수 있는 표현을 확인해주세요."
                    : wasAutoCorrected
                      ? "위험 가능성이 있는 표현을 안전한 문구로 조정했습니다."
                    : "기본 위험 표현이 감지되지 않았습니다."}
              </p>
              <p className="mt-1 text-sm leading-6">
                {needsInspection
                  ? "마지막 검사 결과는 더 이상 표시하지 않습니다. 수정한 문구 기준으로 검사한 뒤 검토·수정·복사해주세요."
                  : hasRisk
                    ? "아래 표현은 사실 여부와 근거를 확인한 뒤, 필요하면 더 구체적인 표현으로 수정해주세요."
                    : wasAutoCorrected
                      ? "자동 변경 내역을 확인하고, 매장 상황에 맞게 직접 다듬은 뒤 다시 검사해주세요."
                    : "검토 완료를 돕는 결과입니다. 실제 사실·가격·조건은 게시 전에 직접 확인해주세요."}
              </p>
            </div>
          </div>

          {!needsInspection && hasRisk && safety && (
            <div className="mt-4 space-y-3">
              {safety.warnings.map((warning, index) => (
                <div
                  key={`${warning.contentType}-${warning.expression}-${index}`}
                  className="min-w-0 rounded-xl bg-white/70 p-3 text-sm leading-6"
                >
                  <p className="font-bold">
                    {warning.contentLabel}: ‘{warning.expression}’
                  </p>
                  <p>{warning.reason}</p>
                  <p className="mt-1 text-[#6F5314]">수정 제안: {warning.suggestion}</p>
                </div>
              ))}
            </div>
          )}

          {!needsInspection && wasAutoCorrected && (
            <div className="mt-4 space-y-3">
              {autoCorrections.map((correction, index) => (
                <div
                  key={`${correction.contentType}-${correction.expression}-${index}`}
                  className="min-w-0 rounded-xl bg-white/70 p-3 text-sm leading-6"
                >
                  <p className="font-bold">{correction.contentLabel}</p>
                  <p>
                    ‘{correction.expression}’ → ‘{correction.replacement}’
                  </p>
                  <p className="mt-1">{correction.reason}</p>
                  <p className="mt-1 text-[#6F5314]">수정 방향: {correction.suggestion}</p>
                </div>
              ))}
            </div>
          )}

          {errorMessage && (
            <p role="alert" className="mt-3 text-sm font-semibold text-red-700">
              {errorMessage}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onInspect}
          disabled={isInspecting}
          className="inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-current px-4 py-2.5 text-sm font-bold transition hover:bg-white/50 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {isInspecting ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {isInspecting ? "검사 중" : "다시 검사"}
        </button>
      </div>
      {safety && !needsInspection && (
        <p className="mt-4 text-xs leading-5 opacity-85">{safety.disclaimer}</p>
      )}
    </section>
  );
}
