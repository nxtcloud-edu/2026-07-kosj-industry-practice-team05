const assert = require("node:assert/strict");
const express = require("express");
const http = require("node:http");
const { after, before, describe, it } = require("node:test");

const { createApp } = require("../src/app");
const errorMiddleware = require("../src/middlewares/error.middleware");
const {
  CONTENT_LIMIT,
  validateMarketingBody,
} = require("../src/schemas/marketing.schema");
const {
  buildFallbackContents,
  buildMarketingPrompt,
  generateMarketingContent,
  parseOpenAiContents,
} = require("../src/services/marketingContent.service");
const {
  inspectMarketingContents,
  RISK_RULES,
  sanitizeMarketingContents,
} = require("../src/services/marketingSafety.service");

const SCENARIO = {
  storeName: "조치원 브루",
  businessType: "카페·음료",
  representativeItems: "아메리카노, 수제 쿠키",
  targetCustomers: "20대, 30대",
  eventInfo: "음료+쿠키 세트 10% 할인",
  tone: "친근하고 따뜻한 말투",
  commercialArea: {
    name: "조치원역 인근",
    recommendationReason: "이동 전후 대기 수요가 있는 상권",
  },
  tourismTarget: {
    name: "조치원역 방문객",
    recommendationReason: "이동 전후 대기 및 휴식 수요",
    characteristics: ["추천 홍보 아이디어: 기차 대기 시간을 활용한 음료·쿠키 세트 홍보"],
  },
};

const UNSAFE_FINAL_CONTENT_PATTERN = /매출(?:을)?\s*보장|최고(?:의)?|100\s*%/;

describe("마케팅 입력 검증", () => {
  it("필수 입력이 없으면 사용자용 400 오류를 만든다", () => {
    assert.throws(
      () => validateMarketingBody({}),
      (error) => error.statusCode === 400 && error.message.includes("가게명")
    );
  });

  it("대표 시나리오를 정규화한다", () => {
    const input = validateMarketingBody({ ...SCENARIO, storeName: "  조치원   브루  " });
    assert.equal(input.storeName, "조치원 브루");
    assert.equal(input.tourismTarget.name, "조치원역 방문객");
  });

  for (const contextField of ["commercialArea", "tourismTarget"]) {
    const contextLabel =
      contextField === "commercialArea" ? "선택 상권 정보" : "관광 연계 대상 정보";
    const invalidContexts = [
      ["name", { name: 123 }],
      ["recommendationReason", { name: "조치원역 인근", recommendationReason: true }],
      ["characteristics", { name: "조치원역 인근", characteristics: ["역세권", 123] }],
    ];

    for (const [property, context] of invalidContexts) {
      it(`${contextLabel}의 ${property}에 비문자열을 허용하지 않는다`, () => {
        assert.throws(
          () =>
            validateMarketingBody({
              ...SCENARIO,
              [contextField]: context,
            }),
          (error) => error?.statusCode === 400 && typeof error.message === "string"
        );
      });
    }
  }
});

describe("규칙 기반 대체 콘텐츠", () => {
  it("가게·메뉴·타깃·이벤트·관광 정보를 모두 반영한다", () => {
    const contents = buildFallbackContents(validateMarketingBody(SCENARIO));
    const combined = Object.values(contents).join(" ");

    assert.match(combined, /조치원 브루/);
    assert.match(combined, /아메리카노, 수제 쿠키/);
    assert.match(combined, /20대, 30대/);
    assert.match(contents.eventCoupon, /음료\+쿠키 세트 10% 할인/);
    assert.match(contents.touristPromotion, /조치원역 방문객/);
    assert.match(contents.creationReason, /이동 전후 대기 수요가 있는 상권/);
    assert.match(contents.creationReason, /이동 전후 대기 및 휴식 수요/);
    assert.match(contents.creationReason, /기차 대기 시간을 활용한 음료·쿠키 세트 홍보/);
    assert.match(contents.touristPromotion, /기차 대기 시간을 활용한 음료·쿠키 세트 홍보/);
    assert.doesNotMatch(combined, /을\(를\)|이\(가\)/);
  });

  it("허용 가능한 최대 입력에서도 모든 결과를 재검사 가능한 길이로 제한한다", async () => {
    const previousProvider = process.env.MARKETING_PROVIDER;
    process.env.MARKETING_PROVIDER = "rule";
    const longText = (character, length) => character.repeat(length);

    try {
      const result = await generateMarketingContent(
        validateMarketingBody({
          storeName: longText("가", 80),
          businessType: longText("업", 80),
          representativeItems: longText("메", 300),
          targetCustomers: longText("타", 200),
          tone: longText("말", 100),
          eventInfo: longText("행", 300),
          commercialArea: {
            name: longText("상", 120),
            recommendationReason: longText("이", 500),
            characteristics: Array.from({ length: 8 }, () => longText("특", 120)),
          },
          tourismTarget: {
            name: longText("관", 120),
            recommendationReason: longText("유", 500),
            characteristics: Array.from({ length: 8 }, () => longText("홍", 120)),
          },
        })
      );

      Object.values(result.contents).forEach((content) => {
        assert.ok(content.length <= CONTENT_LIMIT);
      });
    } finally {
      if (previousProvider === undefined) delete process.env.MARKETING_PROVIDER;
      else process.env.MARKETING_PROVIDER = previousProvider;
    }
  });

  it("선택한 5가지 말투에 따라 실제 문장 스타일이 달라진다", () => {
    const toneCases = [
      ["친근하고 따뜻한 말투", /편한 마음|따뜻한 마음/],
      ["밝고 활기찬 말투", /!/],
      ["차분하고 신뢰감 있는 말투", /안내드립니다|정확하게/],
      ["간결하고 실용적인 말투", /\|/],
      ["고급스럽고 정중한 말투", /선보이는|제안드립니다/],
    ];
    const results = toneCases.map(([tone, pattern]) => {
      const contents = buildFallbackContents(
        validateMarketingBody({ ...SCENARIO, tone })
      );
      assert.match(Object.values(contents).join(" "), pattern);
      return contents;
    });

    [
      "storeIntroduction",
      "snsPost",
      "eventCoupon",
      "touristPromotion",
      "creationReason",
    ].forEach((key) => {
      assert.equal(
        new Set(results.map((contents) => contents[key])).size,
        toneCases.length,
        `${key}가 말투 5종에 따라 달라야 합니다.`
      );
    });

    const tourismGuidesWithoutTarget = toneCases.map(([tone]) =>
      buildFallbackContents(
        validateMarketingBody({ ...SCENARIO, tone, tourismTarget: undefined })
      ).touristPromotion
    );
    assert.equal(new Set(tourismGuidesWithoutTarget).size, toneCases.length);
    tourismGuidesWithoutTarget.forEach((text) => assert.match(text, /관광|방문|대상/));
  });

  it("API 키가 없으면 오류 대신 기본 템플릿을 반환한다", async () => {
    const previousKey = process.env.OPENAI_API_KEY;
    const previousProvider = process.env.MARKETING_PROVIDER;
    delete process.env.OPENAI_API_KEY;
    process.env.MARKETING_PROVIDER = "openai";

    try {
      const result = await generateMarketingContent(validateMarketingBody(SCENARIO));
      assert.equal(result.mode, "rule-fallback");
      assert.equal(result.usedFallback, true);
      assert.equal(result.fallbackReason, "api-key-not-configured");
    } finally {
      if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = previousKey;
      if (previousProvider === undefined) delete process.env.MARKETING_PROVIDER;
      else process.env.MARKETING_PROVIDER = previousProvider;
    }
  });

  it("OpenAI 호출이 실패해도 오류 대신 기본 템플릿을 반환한다", async () => {
    const mockServer = http.createServer((req, res) => {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: { message: "mock failure" } }));
    });
    await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));

    const previous = {
      apiKey: process.env.OPENAI_API_KEY,
      apiUrl: process.env.OPENAI_API_URL,
      provider: process.env.MARKETING_PROVIDER,
      warn: console.warn,
    };
    const address = mockServer.address();
    process.env.OPENAI_API_KEY = "test-key-not-a-real-secret";
    process.env.OPENAI_API_URL = `http://127.0.0.1:${address.port}`;
    process.env.MARKETING_PROVIDER = "openai";
    console.warn = () => {};

    try {
      const result = await generateMarketingContent(validateMarketingBody(SCENARIO));
      assert.equal(result.mode, "rule-fallback");
      assert.equal(result.usedFallback, true);
      assert.equal(result.fallbackReason, "openai-request-failed");
    } finally {
      console.warn = previous.warn;
      if (previous.apiKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = previous.apiKey;
      if (previous.apiUrl === undefined) delete process.env.OPENAI_API_URL;
      else process.env.OPENAI_API_URL = previous.apiUrl;
      if (previous.provider === undefined) delete process.env.MARKETING_PROVIDER;
      else process.env.MARKETING_PROVIDER = previous.provider;
      await new Promise((resolve, reject) =>
        mockServer.close((error) => (error ? reject(error) : resolve()))
      );
    }
  });

  it("OpenAI 결과가 핵심 입력을 반영하지 않으면 기본 템플릿으로 대체한다", async () => {
    const genericContents = {
      storeIntroduction: "편안한 매장을 소개합니다.",
      snsPost: "오늘도 방문해주세요.",
      eventCoupon: "이벤트 내용을 확인해주세요.",
      touristPromotion: "여행 중 잠시 쉬어가세요.",
      creationReason: "일반적인 홍보 문구입니다.",
    };
    const mockServer = http.createServer((req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: JSON.stringify(genericContents) } }],
        })
      );
    });
    await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));

    const previous = {
      apiKey: process.env.OPENAI_API_KEY,
      apiUrl: process.env.OPENAI_API_URL,
      provider: process.env.MARKETING_PROVIDER,
      warn: console.warn,
    };
    const address = mockServer.address();
    process.env.OPENAI_API_KEY = "test-key-not-a-real-secret";
    process.env.OPENAI_API_URL = `http://127.0.0.1:${address.port}`;
    process.env.MARKETING_PROVIDER = "openai";
    console.warn = () => {};

    try {
      const result = await generateMarketingContent(validateMarketingBody(SCENARIO));
      const combined = Object.values(result.contents).join(" ");

      assert.equal(result.usedFallback, true);
      assert.equal(result.fallbackReason, "openai-request-failed");
      assert.match(combined, /조치원 브루/);
      assert.match(combined, /아메리카노, 수제 쿠키/);
      assert.match(result.contents.eventCoupon, /음료\+쿠키 세트 10% 할인/);
      assert.match(result.contents.touristPromotion, /조치원역 방문객/);
    } finally {
      console.warn = previous.warn;
      if (previous.apiKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = previous.apiKey;
      if (previous.apiUrl === undefined) delete process.env.OPENAI_API_URL;
      else process.env.OPENAI_API_URL = previous.apiUrl;
      if (previous.provider === undefined) delete process.env.MARKETING_PROVIDER;
      else process.env.MARKETING_PROVIDER = previous.provider;
      await new Promise((resolve, reject) =>
        mockServer.close((error) => (error ? reject(error) : resolve()))
      );
    }
  });

  it("AI JSON에 필수 결과가 빠지면 프론트엔드로 전달하지 않는다", () => {
    assert.throws(() =>
      parseOpenAiContents({
        choices: [{ message: { content: JSON.stringify({ snsPost: "SNS 문구" }) } }],
      })
    );
  });

  it("OpenAI 프롬프트에 제공되지 않은 사실 생성과 위험 표현 금지 기준을 넣는다", () => {
    const prompt = buildMarketingPrompt(validateMarketingBody(SCENARIO));

    assert.match(prompt, /입력으로 제공되지 않은 사실, 가격, 순위, 효능, 매출, 위치, 수치, 고객 반응을 만들어내지 않는다/);
    RISK_RULES.forEach((rule) => assert.ok(prompt.includes(rule.expression)));
  });
});

describe("허위·과장 위험 표현 검사", () => {
  const riskyPhrases = [
    "무조건 방문하세요",
    "100% 만족 보장",
    "완벽한 선택",
    "반드시 성공하는 이벤트",
    "매출 보장 캠페인",
    "유일한 메뉴",
    "조치원 최고의 카페",
    "지역 1위 매장",
    "최저가 보장",
    "원조 수제 쿠키",
  ];

  riskyPhrases.forEach((phrase) => {
    it(`‘${phrase}’ 위험 가능성을 감지한다`, () => {
      const safety = inspectMarketingContents({ snsPost: phrase });
      assert.equal(safety.hasRisk, true);
      assert.ok(safety.warnings[0].suggestion);
    });
  });

  it("필수 위험 표현 규칙 10종 이상을 한 곳에서 관리한다", () => {
    assert.ok(RISK_RULES.length >= 10);
    assert.deepEqual(
      RISK_RULES.map((rule) => rule.expression),
      ["최저가 보장", "매출 보장", "반드시 성공", "100%", "무조건", "완벽", "유일", "최고", "1위", "원조"]
    );
  });

  it("공백과 줄바꿈이 있어도 ‘매출을 보장한다’를 감지한다", () => {
    const safety = inspectMarketingContents({
      snsPost: "이번 행사로 매출을\n보장한다",
    });

    assert.equal(safety.hasRisk, true);
    assert.equal(safety.warnings[0].expression, "매출을 보장한다");
  });

  it("경고 결과에 콘텐츠 종류·표현·이유·수정 제안과 안내 문구를 담는다", () => {
    const safety = inspectMarketingContents({
      touristPromotion: "조치원 최고의 카페",
    });
    const warning = safety.warnings[0];

    assert.equal(warning.contentType, "touristPromotion");
    assert.equal(warning.contentLabel, "관광객 대상 홍보 문구");
    assert.equal(warning.expression, "최고");
    assert.ok(warning.reason);
    assert.match(warning.suggestion, /조치원역 근처에서 쉬어가기 좋은 카페/);
    assert.match(safety.disclaimer, /게시 전 검토를 돕는 보조 기능/);
  });

  it("일반적인 안내 문구는 차단하지 않는다", () => {
    const safety = inspectMarketingContents({
      snsPost: "조치원역 근처에서 아메리카노와 수제 쿠키를 편하게 즐겨보세요.",
    });
    assert.equal(safety.hasRisk, false);
  });

  it("‘고객 지원 조치를 안내합니다’를 ‘원조’로 오탐하지 않는다", () => {
    const safety = inspectMarketingContents({
      snsPost: "고객 지원 조치를 안내합니다.",
    });

    assert.equal(safety.hasRisk, false);
    assert.deepEqual(safety.warnings, []);
  });

  it("‘오늘 최고기온’을 비교 우위의 ‘최고’로 오탐하지 않는다", () => {
    const safety = inspectMarketingContents({
      snsPost: "오늘 최고기온은 30도입니다.",
    });

    assert.equal(safety.hasRisk, false);
    assert.deepEqual(safety.warnings, []);
  });

  it("‘지역 21위’와 ‘지역 11위’를 1위로 오탐하거나 수정하지 않는다", () => {
    const contents = {
      snsPost: "공개 자료 기준 지역 21위, 지난 조사 11위입니다.",
    };
    const safety = inspectMarketingContents(contents);
    const sanitized = sanitizeMarketingContents(contents);

    assert.equal(safety.hasRisk, false);
    assert.deepEqual(safety.warnings, []);
    assert.equal(sanitized.contents.snsPost, contents.snsPost);
    assert.deepEqual(sanitized.autoCorrections, []);
  });

  it("조사가 들어간 ‘최저가를 보장합니다’ 변형도 감지한다", () => {
    const safety = inspectMarketingContents({
      eventCoupon: "이번 주에는 최저가를 보장합니다.",
    });

    assert.equal(safety.hasRisk, true);
    assert.ok(
      safety.warnings.some(
        (warning) =>
          warning.contentType === "eventCoupon" &&
          warning.expression.includes("최저가")
      )
    );
  });
});

describe("위험 표현 자동 정리", () => {
  const RISKY_CONTENTS = {
    storeIntroduction:
      "조치원 브루는 20대, 30대 고객에게 아메리카노, 수제 쿠키를 소개하며 매출을 보장한다.",
    snsPost: "조치원 최고의 카페를 만나보세요.",
    eventCoupon: "음료+쿠키 세트 10% 할인으로 100% 만족 보장 쿠폰입니다.",
    touristPromotion:
      "조치원역 방문객을 위한 안내와 기차 대기 시간을 활용한 음료·쿠키 세트 홍보입니다.",
    creationReason: "조치원역 인근 상권과 입력한 가게·메뉴 정보를 반영했습니다.",
  };

  it("위험 표현을 결과에서 제거하고 자동 수정 근거를 남긴다", () => {
    const sanitized = sanitizeMarketingContents(RISKY_CONTENTS);
    const combined = Object.values(sanitized.contents).join(" ");

    assert.doesNotMatch(combined, UNSAFE_FINAL_CONTENT_PATTERN);
    assert.ok(Array.isArray(sanitized.autoCorrections));
    assert.ok(sanitized.autoCorrections.length >= 3);

    for (const correction of sanitized.autoCorrections) {
      assert.ok(correction.contentType);
      assert.ok(correction.expression);
      assert.ok(correction.reason);
      assert.ok(correction.suggestion);
      assert.equal(typeof correction.replacement, "string");
      assert.ok(correction.replacement.trim());
      assert.doesNotMatch(correction.replacement, UNSAFE_FINAL_CONTENT_PATTERN);
    }
  });

  it("rule fallback에 위험 이벤트 정보가 들어와도 최종 결과를 안전하게 정리한다", async () => {
    const previousProvider = process.env.MARKETING_PROVIDER;
    process.env.MARKETING_PROVIDER = "rule";

    try {
      const result = await generateMarketingContent(
        validateMarketingBody({
          ...SCENARIO,
          eventInfo: "100% 만족 보장, 매출을 보장한다",
        })
      );
      const combined = Object.values(result.contents).join(" ");

      assert.equal(result.usedFallback, true);
      assert.doesNotMatch(combined, UNSAFE_FINAL_CONTENT_PATTERN);
      assert.ok(Array.isArray(result.safety.autoCorrections));
      assert.ok(result.safety.autoCorrections.length > 0);
      assert.equal(result.safety.hasRisk, false);
    } finally {
      if (previousProvider === undefined) delete process.env.MARKETING_PROVIDER;
      else process.env.MARKETING_PROVIDER = previousProvider;
    }
  });

  it("OpenAI가 200으로 위험 JSON을 반환해도 최종 결과를 안전하게 정리한다", async () => {
    const mockServer = http.createServer((req, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify(RISKY_CONTENTS),
              },
            },
          ],
        })
      );
    });
    await new Promise((resolve) => mockServer.listen(0, "127.0.0.1", resolve));

    const previous = {
      apiKey: process.env.OPENAI_API_KEY,
      apiUrl: process.env.OPENAI_API_URL,
      provider: process.env.MARKETING_PROVIDER,
    };
    const address = mockServer.address();
    process.env.OPENAI_API_KEY = "test-key-not-a-real-secret";
    process.env.OPENAI_API_URL = `http://127.0.0.1:${address.port}`;
    process.env.MARKETING_PROVIDER = "openai";

    try {
      const result = await generateMarketingContent(validateMarketingBody(SCENARIO));
      const combined = Object.values(result.contents).join(" ");

      assert.equal(result.usedFallback, false);
      assert.equal(result.mode, "openai");
      assert.doesNotMatch(combined, UNSAFE_FINAL_CONTENT_PATTERN);
      assert.ok(Array.isArray(result.safety.autoCorrections));
      assert.ok(result.safety.autoCorrections.length >= 3);
      assert.equal(result.safety.hasRisk, false);
    } finally {
      if (previous.apiKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = previous.apiKey;
      if (previous.apiUrl === undefined) delete process.env.OPENAI_API_URL;
      else process.env.OPENAI_API_URL = previous.apiUrl;
      if (previous.provider === undefined) delete process.env.MARKETING_PROVIDER;
      else process.env.MARKETING_PROVIDER = previous.provider;
      await new Promise((resolve, reject) =>
        mockServer.close((error) => (error ? reject(error) : resolve()))
      );
    }
  });
});

describe("POST /api/marketing/generate", () => {
  let server;
  let baseUrl;
  let previousProvider;

  before(async () => {
    previousProvider = process.env.MARKETING_PROVIDER;
    process.env.MARKETING_PROVIDER = "rule";
    server = createApp().listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve()))
    );
    if (previousProvider === undefined) delete process.env.MARKETING_PROVIDER;
    else process.env.MARKETING_PROVIDER = previousProvider;
  });

  it("필수 입력 누락 시 친절한 오류를 반환한다", async () => {
    const response = await fetch(`${baseUrl}/api/marketing/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    const data = await response.json();

    assert.equal(response.status, 400);
    assert.equal(data.error, true);
    assert.match(data.message, /가게명/);
  });

  it("잘못된 JSON 본문은 파서 문구 대신 재시도 안내를 반환한다", async () => {
    const previousError = console.error;
    console.error = () => {};

    try {
      const response = await fetch(`${baseUrl}/api/marketing/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: '{"storeName":',
      });
      const data = await response.json();

      assert.equal(response.status, 400);
      assert.equal(data.error, true);
      assert.match(data.message, /다시 시도/);
      assert.doesNotMatch(
        data.message,
        /SyntaxError|Unexpected|JSON|position|parser/i
      );
    } finally {
      console.error = previousError;
    }
  });

  it("대표 시나리오를 콘텐츠 종류별 JSON으로 반환한다", async () => {
    const response = await fetch(`${baseUrl}/api/marketing/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(SCENARIO),
    });
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.usedFallback, true);
    assert.ok(data.contents.storeIntroduction);
    assert.ok(data.contents.snsPost);
    assert.ok(data.contents.eventCoupon);
    assert.ok(data.contents.touristPromotion);
    assert.ok(data.contents.creationReason);
    assert.equal(typeof data.safety.hasRisk, "boolean");
    assert.ok(Array.isArray(data.safety.warnings));
    assert.match(data.safety.disclaimer, /게시 전 검토를 돕는 보조 기능/);
  });

  it("수정 후 재검사 API가 새 위험 표현을 감지하고 사라진 경고를 해제한다", async () => {
    const riskyResponse = await fetch(`${baseUrl}/api/marketing/inspect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: { snsPost: "조치원 최고의 카페에서 무조건 방문하세요" },
      }),
    });
    const riskyData = await riskyResponse.json();

    assert.equal(riskyResponse.status, 200);
    assert.equal(riskyData.hasRisk, true);
    assert.equal(riskyData.warnings[0].contentType, "snsPost");
    assert.ok(riskyData.warnings.some((warning) => warning.expression === "최고"));
    assert.ok(riskyData.warnings.some((warning) => warning.expression === "무조건"));

    const correctedResponse = await fetch(`${baseUrl}/api/marketing/inspect`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: {
          snsPost: "조치원역 근처에서 아메리카노와 수제 쿠키를 편하게 즐겨보세요.",
        },
      }),
    });
    const correctedData = await correctedResponse.json();

    assert.equal(correctedResponse.status, 200);
    assert.equal(correctedData.hasRisk, false);
    assert.deepEqual(correctedData.warnings, []);
  });
});

describe("예상 밖 서버 오류 응답", () => {
  it("내부 기술 문구를 숨기고 재시도 안내를 반환한다", async () => {
    const app = express();
    app.get("/boom", () => {
      throw new Error("INTERNAL_PARSER_DETAIL_SHOULD_NOT_LEAK");
    });
    app.use(errorMiddleware);

    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    const address = server.address();
    const previousError = console.error;
    console.error = () => {};

    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/boom`);
      const data = await response.json();

      assert.equal(response.status, 500);
      assert.equal(data.error, true);
      assert.match(data.message, /다시 시도/);
      assert.doesNotMatch(
        data.message,
        /INTERNAL_PARSER_DETAIL_SHOULD_NOT_LEAK|parser|internal/i
      );
    } finally {
      console.error = previousError;
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve()))
      );
    }
  });
});
