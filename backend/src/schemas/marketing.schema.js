const { createHttpError } = require("../utils/httpError");

const TEXT_LIMITS = {
  storeName: 80,
  businessType: 80,
  representativeItems: 300,
  targetCustomers: 200,
  tone: 100,
  eventInfo: 300,
};

const CONTENT_LIMIT = 1600;
const RECHECKABLE_CONTENT_TYPES = [
  "storeIntroduction",
  "snsPost",
  "eventCoupon",
  "touristPromotion",
  "creationReason",
];

const FIELD_LABELS = {
  storeName: "가게명",
  businessType: "업종",
  representativeItems: "대표 메뉴 또는 상품",
  targetCustomers: "타깃 고객",
  tone: "원하는 말투",
  eventInfo: "이벤트 또는 할인 정보",
};

const REQUIRED_FIELDS = [
  "storeName",
  "businessType",
  "representativeItems",
  "targetCustomers",
  "tone",
];

function normalizeText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function validateTextField(body, field) {
  if (
    body[field] !== undefined &&
    body[field] !== null &&
    typeof body[field] !== "string"
  ) {
    throw createHttpError(400, `${FIELD_LABELS[field]} 형식이 올바르지 않습니다.`);
  }

  const value = normalizeText(body[field]);
  const label = FIELD_LABELS[field];

  if (REQUIRED_FIELDS.includes(field) && !value) {
    throw createHttpError(400, `${label}을(를) 입력해주세요.`);
  }
  if (value.length > TEXT_LIMITS[field]) {
    throw createHttpError(400, `${label}은(는) ${TEXT_LIMITS[field]}자 이하로 입력해주세요.`);
  }

  return value || null;
}

function normalizeStringList(value, label) {
  if (value === undefined || value === null || value === "") {
    return [];
  }

  const items = Array.isArray(value) ? value : [value];
  if (items.some((item) => typeof item !== "string")) {
    throw createHttpError(400, `${label}은(는) 문자열 항목으로 입력해주세요.`);
  }
  const normalized = items.map(normalizeText).filter(Boolean);
  if (normalized.some((item) => item.length > 120) || normalized.length > 8) {
    throw createHttpError(400, `${label}은(는) 항목당 120자, 최대 8개까지 입력할 수 있습니다.`);
  }
  return normalized;
}

function normalizeContext(value, label) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value === "string") {
    const name = normalizeText(value);
    if (name.length > 120) {
      throw createHttpError(400, `${label}은(는) 120자 이하로 입력해주세요.`);
    }
    return name ? { name, recommendationReason: null, characteristics: [] } : null;
  }

  if (typeof value !== "object" || Array.isArray(value)) {
    throw createHttpError(400, `${label} 형식이 올바르지 않습니다.`);
  }

  if (value.name !== undefined && value.name !== null && typeof value.name !== "string") {
    throw createHttpError(400, `${label} 이름은 문자열로 입력해주세요.`);
  }
  if (
    value.recommendationReason !== undefined &&
    value.recommendationReason !== null &&
    typeof value.recommendationReason !== "string"
  ) {
    throw createHttpError(400, `${label} 추천 이유는 문자열로 입력해주세요.`);
  }

  const name = normalizeText(value.name);
  const recommendationReason = normalizeText(value.recommendationReason);
  const characteristics = normalizeStringList(value.characteristics, `${label} 특징`);

  if (!name && !recommendationReason && characteristics.length === 0) {
    return null;
  }
  if (name.length > 120 || recommendationReason.length > 500) {
    throw createHttpError(400, `${label}의 이름은 120자, 추천 이유는 500자 이하로 입력해주세요.`);
  }

  return {
    name: name || label,
    recommendationReason: recommendationReason || null,
    characteristics,
  };
}

function validateMarketingBody(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createHttpError(400, "입력 정보를 확인해주세요.");
  }

  return {
    storeName: validateTextField(body, "storeName"),
    businessType: validateTextField(body, "businessType"),
    representativeItems: validateTextField(body, "representativeItems"),
    targetCustomers: validateTextField(body, "targetCustomers"),
    tone: validateTextField(body, "tone"),
    eventInfo: validateTextField(body, "eventInfo"),
    commercialArea: normalizeContext(body.commercialArea, "선택 상권 정보"),
    tourismTarget: normalizeContext(body.tourismTarget, "관광 연계 대상 정보"),
  };
}

function validateMarketingSafetyBody(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createHttpError(400, "검사할 콘텐츠를 확인해주세요.");
  }
  if (!body.contents || typeof body.contents !== "object" || Array.isArray(body.contents)) {
    throw createHttpError(400, "콘텐츠 종류별 문구를 입력해주세요.");
  }

  const unknownTypes = Object.keys(body.contents).filter(
    (contentType) => !RECHECKABLE_CONTENT_TYPES.includes(contentType)
  );
  if (unknownTypes.length > 0) {
    throw createHttpError(400, "알 수 없는 콘텐츠 종류가 포함되어 있습니다.");
  }

  const contents = {};
  let hasContent = false;

  RECHECKABLE_CONTENT_TYPES.forEach((contentType) => {
    const value = body.contents[contentType];
    if (value === undefined || value === null) {
      return;
    }
    if (typeof value !== "string") {
      throw createHttpError(400, "콘텐츠 문구는 문자열로 입력해주세요.");
    }
    if (value.length > CONTENT_LIMIT) {
      throw createHttpError(
        400,
        `콘텐츠 문구는 ${CONTENT_LIMIT}자 이하로 입력해주세요.`
      );
    }

    contents[contentType] = value;
    hasContent = hasContent || Boolean(value.trim());
  });

  if (!hasContent) {
    throw createHttpError(400, "검사할 문구를 하나 이상 입력해주세요.");
  }

  return contents;
}

module.exports = {
  CONTENT_LIMIT,
  RECHECKABLE_CONTENT_TYPES,
  validateMarketingBody,
  validateMarketingSafetyBody,
};
