import { type FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  Info,
  MapPin,
  Megaphone,
  RefreshCw,
  Search,
  Tag,
} from "lucide-react";

import {
  getTourismRecommendations,
  type TourismRecommendationItem,
  type TourismRecommendationResponse,
} from "../lib/api";

type TourismStatus = "idle" | "loading" | "ready" | "error";

const INPUT_CLASS =
  "mt-2 w-full min-w-0 rounded-xl border border-[#CDD5D0] bg-white px-4 py-3 text-[#17211D] outline-none transition focus:border-[#2F7565] focus:ring-2 focus:ring-[#2F7565]/15";

function getFriendlyError(error: unknown) {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "관광 연계 추천을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.";
}

function getMarketingPath(item: TourismRecommendationItem) {
  const query = new URLSearchParams({
    tourismTarget: item.tourismName,
    tourismReason: item.recommendationReason,
    tourismIdea: item.promotionIdea,
  });

  return `/marketing?${query.toString()}`;
}

function TourismRecommendationCard({
  item,
  isSelected,
  onSelect,
}: {
  item: TourismRecommendationItem;
  isSelected: boolean;
  onSelect: (id: string) => void;
}) {
  return (
    <article
      className={`min-w-0 rounded-2xl border bg-white p-5 shadow-sm transition sm:p-6 ${
        isSelected ? "border-[#2F7565] ring-2 ring-[#2F7565]/20" : "border-[#D9DED7]"
      }`}
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="inline-flex max-w-full items-center gap-1 rounded-full bg-[#E8F4EF] px-2.5 py-1 text-xs font-bold text-[#246451]">
            <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="break-words">{item.tourismType}</span>
          </p>
          <h2 className="mt-3 break-words text-xl font-bold text-[#173F35]">{item.tourismName}</h2>
        </div>
        <span className="shrink-0 rounded-full bg-[#FFF3D8] px-2.5 py-1 text-xs font-bold text-[#806018]">
          적합도 {item.score}점
        </span>
      </div>

      <p className="mt-3 flex min-w-0 items-start gap-2 break-words text-sm leading-6 text-[#59635E]">
        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#2F7565]" aria-hidden="true" />
        <span>{item.location}</span>
      </p>

      {item.recommendedBusinessTypes.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2" aria-label="추천 업종">
          {item.recommendedBusinessTypes.map((businessType) => (
            <span
              key={businessType}
              className="max-w-full break-words rounded-full bg-[#F7F6F1] px-2.5 py-1 text-xs font-semibold text-[#59635E]"
            >
              {businessType}
            </span>
          ))}
        </div>
      )}

      <div className="mt-5 space-y-3 border-t border-[#E5E8E4] pt-5 text-sm leading-6">
        <section className="min-w-0">
          <h3 className="font-bold text-[#173F35]">추천 이유</h3>
          <p className="mt-1 break-words text-[#59635E]">{item.recommendationReason}</p>
        </section>
        <section className="min-w-0">
          <h3 className="font-bold text-[#173F35]">홍보 아이디어</h3>
          <p className="mt-1 break-words text-[#59635E]">{item.promotionIdea}</p>
        </section>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => onSelect(item.id)}
          aria-pressed={isSelected}
          className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7565] focus-visible:ring-offset-2 ${
            isSelected
              ? "border-[#2F7565] bg-[#E8F4EF] text-[#173F35]"
              : "border-[#B8C0BC] bg-white text-[#173F35] hover:bg-[#F7F6F1]"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {isSelected ? "선택됨" : "이 추천 선택"}
        </button>
        <Link
          to={getMarketingPath(item)}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#173F35] px-4 py-3 text-center text-sm font-bold text-white transition hover:bg-[#0f2c25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7565] focus-visible:ring-offset-2"
        >
          <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
          AI 마케팅에 활용
        </Link>
      </div>
    </article>
  );
}

export default function Tourism() {
  const [searchParams, setSearchParams] = useSearchParams();
  const criteria = useMemo(
    () => ({
      businessType: searchParams.get("businessType")?.trim() || "",
      area: searchParams.get("area")?.trim() || "",
    }),
    [searchParams]
  );
  const [businessType, setBusinessType] = useState(criteria.businessType);
  const [area, setArea] = useState(criteria.area);
  const [status, setStatus] = useState<TourismStatus>("idle");
  const [data, setData] = useState<TourismRecommendationResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [formError, setFormError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [requestVersion, setRequestVersion] = useState(0);

  const selectedItem = useMemo(
    () => data?.items.find((item) => item.id === selectedId) || null,
    [data, selectedId]
  );

  useEffect(() => {
    setBusinessType(criteria.businessType);
    setArea(criteria.area);
  }, [criteria.area, criteria.businessType]);

  useEffect(() => {
    if (!criteria.businessType && !criteria.area) {
      setStatus("idle");
      setData(null);
      setErrorMessage("");
      setSelectedId(null);
      return;
    }

    let isCurrent = true;
    setStatus("loading");
    setErrorMessage("");
    setSelectedId(null);

    void getTourismRecommendations({
      businessType: criteria.businessType || undefined,
      area: criteria.area || undefined,
    })
      .then((result) => {
        if (!isCurrent) return;
        setData(result);
        setStatus("ready");
      })
      .catch((error) => {
        if (!isCurrent) return;
        setData(null);
        setErrorMessage(getFriendlyError(error));
        setStatus("error");
      });

    return () => {
      isCurrent = false;
    };
  }, [criteria.area, criteria.businessType, requestVersion]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextBusinessType = businessType.trim();
    const nextArea = area.trim();
    if (!nextBusinessType && !nextArea) {
      setFormError("업종 또는 상권을 하나 이상 입력해주세요.");
      return;
    }

    const nextSearch = new URLSearchParams();
    if (nextBusinessType) nextSearch.set("businessType", nextBusinessType);
    if (nextArea) nextSearch.set("area", nextArea);

    setFormError("");
    setStatus("loading");
    setData(null);
    setErrorMessage("");
    setSelectedId(null);
    setSearchParams(nextSearch);
    setRequestVersion((current) => current + 1);
  }

  function resetCriteria() {
    setBusinessType("");
    setArea("");
    setFormError("");
    setStatus("idle");
    setData(null);
    setErrorMessage("");
    setSelectedId(null);
    setSearchParams({});
  }

  function retryRequest() {
    setStatus("loading");
    setData(null);
    setErrorMessage("");
    setSelectedId(null);
    setRequestVersion((current) => current + 1);
  }

  const hasItems = status === "ready" && Boolean(data?.items.length);

  return (
    <div className="flex-grow bg-[#F7F6F1] py-8 sm:py-10">
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
        <section className="rounded-3xl border border-[#D9DED7] bg-white p-5 shadow-sm sm:p-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0 max-w-3xl">
              <p className="inline-flex items-center gap-2 rounded-full bg-[#E8F4EF] px-3 py-1.5 text-sm font-bold text-[#246451]">
                <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
                관광 데이터 연계
              </p>
              <h1 className="mt-4 break-words text-3xl font-bold tracking-tight text-[#173F35] sm:text-4xl">
                관광 연계 추천
              </h1>
              <p className="mt-3 break-words leading-7 text-[#59635E]">
                업종 또는 상권 조건에 맞는 관광 자원을 확인하고, 선택한 추천을 AI 마케팅 입력에 바로 활용하세요.
              </p>
            </div>
            <Link
              to="/marketing"
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-[#B8C0BC] px-4 py-3 text-sm font-bold text-[#173F35] transition hover:bg-[#F7F6F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7565] focus-visible:ring-offset-2"
            >
              <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
              AI 마케팅으로 이동
            </Link>
          </div>

          <form className="mt-7 grid grid-cols-1 gap-4 border-t border-[#E5E8E4] pt-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end" onSubmit={handleSubmit}>
            <label className="min-w-0 text-sm font-bold text-[#17211D]" htmlFor="tourism-business-type">
              업종 <span className="font-normal text-[#6B726D]">(선택)</span>
              <input
                id="tourism-business-type"
                value={businessType}
                onChange={(event) => {
                  setBusinessType(event.target.value);
                  setFormError("");
                }}
                className={INPUT_CLASS}
                placeholder="예: 카페·음료"
                maxLength={80}
              />
            </label>
            <label className="min-w-0 text-sm font-bold text-[#17211D]" htmlFor="tourism-area">
              상권 또는 관광지명 <span className="font-normal text-[#6B726D]">(선택)</span>
              <input
                id="tourism-area"
                value={area}
                onChange={(event) => {
                  setArea(event.target.value);
                  setFormError("");
                }}
                className={INPUT_CLASS}
                placeholder="예: 조치원역 인근"
                maxLength={120}
              />
            </label>
            <div className="grid grid-cols-2 gap-3 lg:flex">
              <button
                type="submit"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#173F35] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#0f2c25] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7565] focus-visible:ring-offset-2"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
                조회하기
              </button>
              <button
                type="button"
                onClick={resetCriteria}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#B8C0BC] bg-white px-5 py-3 text-sm font-bold text-[#173F35] transition hover:bg-[#F7F6F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7565] focus-visible:ring-offset-2"
              >
                초기화
              </button>
            </div>
          </form>

          {formError && (
            <p className="mt-3 break-words text-sm font-medium text-red-700" role="alert">
              {formError}
            </p>
          )}
        </section>

        <section className="mt-8" aria-live="polite" aria-busy={status === "loading"}>
          {status === "idle" && (
            <div className="rounded-2xl border border-dashed border-[#B8C0BC] bg-white p-8 text-center sm:p-12">
              <Search className="mx-auto h-8 w-8 text-[#2F7565]" aria-hidden="true" />
              <h2 className="mt-4 text-xl font-bold text-[#173F35]">관광 연계 조건을 입력해주세요</h2>
              <p className="mx-auto mt-2 max-w-xl break-words leading-6 text-[#59635E]">
                업종 또는 상권을 하나 이상 입력하면 실제 관광 추천 API 결과를 표시합니다.
              </p>
            </div>
          )}

          {status === "loading" && (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="관광 추천을 불러오는 중">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="min-h-80 animate-pulse rounded-2xl border border-[#D9DED7] bg-white p-5 sm:p-6">
                  <div className="h-5 w-20 rounded bg-[#E5E8E4]" />
                  <div className="mt-4 h-7 w-2/3 rounded bg-[#E5E8E4]" />
                  <div className="mt-4 h-4 w-full rounded bg-[#E5E8E4]" />
                  <div className="mt-2 h-4 w-5/6 rounded bg-[#E5E8E4]" />
                  <div className="mt-8 h-11 w-full rounded-xl bg-[#E5E8E4]" />
                </div>
              ))}
            </div>
          )}

          {status === "error" && (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-red-900 sm:p-6" role="alert">
              <div className="flex min-w-0 gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="font-bold">관광 추천을 불러오지 못했습니다</h2>
                  <p className="mt-1 break-words text-sm leading-6">{errorMessage}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={retryRequest}
                className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-300 bg-white px-4 py-3 text-sm font-bold text-red-900 transition hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2"
              >
                <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
                다시 시도
              </button>
            </div>
          )}

          {status === "ready" && data && (
            <>
              <div className="mb-5 flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h2 className="break-words text-2xl font-bold text-[#173F35]">관광 연계 추천 결과</h2>
                  <p className="mt-1 break-words text-sm leading-6 text-[#59635E]">
                    {data.criteria.businessType && `업종: ${data.criteria.businessType}`}
                    {data.criteria.businessType && data.criteria.area && " · "}
                    {data.criteria.area && `상권/관광지: ${data.criteria.area}`}
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold text-[#246451]">{data.items.length}건</span>
              </div>

              {data.notice && (
                <div className="mb-5 flex min-w-0 gap-3 rounded-2xl border border-amber-200 bg-[#FFF8E7] p-4 text-sm leading-6 text-[#6F5515]">
                  <Info className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
                  <p className="min-w-0 break-words">{data.notice}</p>
                </div>
              )}

              {selectedItem && (
                <div className="mb-5 flex min-w-0 gap-3 rounded-2xl border border-[#BFE0D1] bg-[#E8F4EF] p-4 text-sm leading-6 text-[#173F35]" role="status">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#246451]" aria-hidden="true" />
                  <p className="min-w-0 break-words">
                    <strong>{selectedItem.tourismName}</strong>을(를) 선택했습니다. 카드의 <strong>AI 마케팅에 활용</strong> 버튼으로 해당 관광 정보를 전달할 수 있습니다.
                  </p>
                </div>
              )}

              {hasItems ? (
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {data.items.map((item) => (
                    <TourismRecommendationCard
                      key={item.id}
                      item={item}
                      isSelected={selectedId === item.id}
                      onSelect={setSelectedId}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#B8C0BC] bg-white p-8 text-center sm:p-12">
                  <Compass className="mx-auto h-8 w-8 text-[#806018]" aria-hidden="true" />
                  <h3 className="mt-4 text-xl font-bold text-[#173F35]">맞는 관광 자원이 없습니다</h3>
                  <p className="mx-auto mt-2 max-w-xl break-words leading-6 text-[#59635E]">
                    {data.emptyMessage || "다른 업종 또는 상권 조건으로 다시 조회해주세요."}
                  </p>
                  <button
                    type="button"
                    onClick={resetCriteria}
                    className="mt-5 inline-flex min-h-11 items-center justify-center rounded-xl border border-[#B8C0BC] bg-white px-4 py-3 text-sm font-bold text-[#173F35] transition hover:bg-[#F7F6F1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F7565] focus-visible:ring-offset-2"
                  >
                    조건 다시 입력하기
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
