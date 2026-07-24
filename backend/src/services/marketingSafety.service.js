const CONTENT_LABELS = {
  storeIntroduction: "매장 소개 문구",
  snsPost: "SNS 게시글",
  eventCoupon: "이벤트 또는 쿠폰 문구",
  touristPromotion: "관광객 대상 홍보 문구",
  creationReason: "콘텐츠 생성 이유",
};

const REVIEW_DISCLAIMER =
  "이 검사는 게시 전 검토를 돕는 보조 기능이며 법률 판단을 대신하지 않습니다. 사실·가격·순위 표현의 근거와 실제 이용 조건을 직접 확인해주세요.";

const RISK_RULES = [
  {
    expression: "최저가 보장",
    pattern: /최저가(?:를)?보장(?:한다|합니다|해요|함|됩니다)?/,
    allowWhitespace: true,
    replacementPattern: /최저가\s*(?:를\s*)?보장(?:한다|합니다|해요|함|됩니다)?/g,
    safeReplacement: "확인 가능한 할인 조건",
    reason: "가격 우위를 객관적으로 입증하기 어려울 수 있습니다.",
    suggestion: "가격·할인 조건과 적용 기간을 사실대로 안내해보세요.",
  },
  {
    expression: "매출 보장",
    pattern: /매출(?:을)?보장(?:한다|합니다|해드립니다|됩니다)?/,
    allowWhitespace: true,
    replacementPattern: /매출\s*(?:을\s*)?보장(?:한다|합니다|해드립니다|됩니다|해요|함)?/g,
    safeReplacement: "방문 유도에 도움이 될 수 있는 구성",
    reason: "매출 결과를 확정적으로 약속하는 표현은 실제 결과와 다를 수 있습니다.",
    suggestion: "방문 유도에 도움이 될 수 있는 메뉴·혜택 구성을 구체적으로 안내해보세요.",
  },
  {
    expression: "반드시 성공",
    pattern: /반드시성공(?:한다|합니다|하는|할)?/,
    allowWhitespace: true,
    replacementPattern: /반드시\s*성공(?:한다|합니다|하는|할)?/g,
    safeReplacement: "좋은 반응을 기대하며 준비한",
    reason: "성과를 확정하는 표현은 실제 결과와 다를 수 있습니다.",
    suggestion: "좋은 반응을 기대하며 준비한 행사처럼 기대 수준으로 표현해보세요.",
  },
  {
    expression: "100%",
    pattern: /100(?:%|퍼센트)/,
    allowWhitespace: true,
    replacementPattern: /100\s*(?:%|퍼센트)(?:\s*만족(?:을)?\s*보장(?:한다|합니다|해요)?)?/g,
    safeReplacement: "만족도를 높이기 위해 준비한 구성",
    reason: "근거 없이 완전한 결과를 보장하는 것으로 받아들여질 수 있습니다.",
    suggestion: "만족도를 높이기 위해 준비한 점을 구체적으로 설명해보세요.",
  },
  {
    expression: "무조건",
    pattern: /무조건/,
    replacementPattern: /무조건/g,
    safeReplacement: "이용 조건을 확인하고",
    reason: "조건이나 예외가 없는 확정적 표현으로 오해될 수 있습니다.",
    suggestion: "적용 대상과 조건을 함께 적거나 ‘도움이 될 수 있는’처럼 완화해보세요.",
  },
  {
    expression: "완벽",
    pattern: /완벽/,
    replacementPattern: /완벽(?:한|하게|히)?/g,
    safeReplacement: "정성껏 준비한",
    reason: "품질을 절대적으로 단정하는 표현은 확인 가능한 근거가 필요합니다.",
    suggestion: "정성껏 준비한 메뉴·서비스의 구체적인 특징으로 바꿔보세요.",
  },
  {
    expression: "유일",
    pattern: /유일/,
    replacementPattern: /유일(?:한|하게)?/g,
    safeReplacement: "특색 있는",
    reason: "독점적 지위를 뜻하는 표현은 객관적인 확인이 필요합니다.",
    suggestion: "‘특색 있는’처럼 확인 가능한 매장 특징을 중심으로 표현해보세요.",
  },
  {
    expression: "최고",
    pattern: /최고(?!기온|점|치)/,
    replacementPattern: /최고(?!기온|점|치)(?:의|인)?/g,
    safeReplacement: "매력 있는",
    reason: "비교 우위를 단정하려면 객관적인 근거가 필요합니다.",
    suggestion:
      "비교 표현 대신 위치·메뉴·분위기를 적어보세요. 예: ‘조치원역 근처에서 쉬어가기 좋은 카페’.",
  },
  {
    expression: "1위",
    pattern: /(?<!\d)(?:제)?1위(?!\d)/,
    allowWhitespace: true,
    replacementPattern: /(?<!\d)(?:제\s*)?1\s*위(?!\d)/g,
    safeReplacement: "주목해볼",
    reason: "순위 표현에는 조사 기관, 기준, 기간 같은 근거가 필요합니다.",
    suggestion: "순위 대신 고객이 확인할 수 있는 메뉴·서비스 정보를 안내해보세요.",
  },
  {
    expression: "원조",
    pattern: /원조/,
    replacementPattern: /원조/g,
    safeReplacement: "정성껏 준비한",
    reason: "역사적 선점이나 원조 여부를 확인할 수 있는 근거가 필요합니다.",
    suggestion: "‘오래 준비해 온’처럼 확인 가능한 매장 이야기로 바꿔보세요.",
  },
];

function normalizeForMatch(value, removeWhitespace) {
  const source = String(value || "").normalize("NFC");
  const characters = [];
  const indexes = [];

  for (let index = 0; index < source.length; index += 1) {
    if (removeWhitespace && /\s/.test(source[index])) {
      continue;
    }
    characters.push(source[index]);
    indexes.push(index);
  }

  return {
    source,
    text: characters.join(""),
    indexes,
  };
}

function compactText(value) {
  return normalizeForMatch(value, true);
}

function findRuleMatch(value, rule) {
  const normalized = normalizeForMatch(value, Boolean(rule.allowWhitespace));
  const match = normalized.text.match(rule.pattern);
  if (!match || match.index === undefined) {
    return null;
  }

  const startIndex = normalized.indexes[match.index];
  const endIndex = normalized.indexes[match.index + match[0].length - 1] + 1;
  return {
    expression: normalized.source
      .slice(startIndex, endIndex)
      .replace(/\s+/g, " ")
      .trim(),
    startIndex,
    endIndex,
  };
}

function inspectMarketingContents(contents = {}) {
  const warnings = [];

  Object.entries(CONTENT_LABELS).forEach(([contentType, contentLabel]) => {
    const text = String(contents[contentType] || "");
    if (!text.trim()) {
      return;
    }

    RISK_RULES.forEach((rule) => {
      const match = findRuleMatch(text, rule);
      if (!match) {
        return;
      }

      warnings.push({
        contentType,
        contentLabel,
        expression: match.expression,
        reason: rule.reason,
        suggestion: rule.suggestion,
      });
    });
  });

  return {
    hasRisk: warnings.length > 0,
    warnings,
    wasAutoCorrected: false,
    autoCorrections: [],
    disclaimer: REVIEW_DISCLAIMER,
  };
}

function sanitizeMarketingContents(contents = {}) {
  const sanitizedContents = { ...contents };
  const autoCorrections = [];

  Object.entries(CONTENT_LABELS).forEach(([contentType, contentLabel]) => {
    let text = String(contents[contentType] || "");

    RISK_RULES.forEach((rule) => {
      rule.replacementPattern.lastIndex = 0;
      text = text.replace(rule.replacementPattern, (expression) => {
        autoCorrections.push({
          contentType,
          contentLabel,
          expression: expression.replace(/\s+/g, " ").trim(),
          reason: rule.reason,
          suggestion: rule.suggestion,
          replacement: rule.safeReplacement,
        });
        return rule.safeReplacement;
      });
    });

    sanitizedContents[contentType] = text;
  });

  return {
    contents: sanitizedContents,
    autoCorrections,
  };
}

module.exports = {
  CONTENT_LABELS,
  REVIEW_DISCLAIMER,
  RISK_RULES,
  compactText,
  inspectMarketingContents,
  sanitizeMarketingContents,
};
