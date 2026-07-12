\# AI 기반 소상공인 상권 분석·마케팅 실행 지원 플랫폼



\## 프로젝트 개요



이 프로젝트는 서울 공공 상권 데이터를 기반으로 소상공인에게 상권 추천과 분석 정보를 제공하고,

AI 마케팅 콘텐츠 생성 및 샘플 관광 데이터 기반 관광 연계 아이디어 추천으로 확장하는 MVP 앱입니다.



기존 상권 추천 프로토타입을 기반으로,

이번 인턴십 RFP 요구사항에 맞춰 AI 마케팅 콘텐츠 생성과 관광 연계 기능을 추가하는 방향으로 개발합니다.



\## 해결하려는 문제



소상공인은 복잡한 상권 데이터를 직접 해석하기 어렵고,

마케팅 콘텐츠를 제작하거나 주변 관광 자원과 연결해 홍보 전략을 세우는 데 시간과 비용 부담이 큽니다.



본 프로젝트는 상권 분석 결과를 AI 기반 마케팅 실행 아이디어로 연결해,

소상공인이 더 쉽게 홍보 전략을 수립하고 실행할 수 있도록 돕는 것을 목표로 합니다.



\## MVP 범위



이번 MVP5의 핵심 흐름은 다음과 같습니다.



1\. 서울 공공 상권 데이터 기반 상권 추천

2\. 추천 이유 및 주요 지표 확인

3\. 가게 정보 입력

4\. AI 마케팅 콘텐츠 생성

5\. 샘플 관광 데이터 기반 관광 연계 아이디어 제안



\## 기술 스택



\- Frontend: React, Vite, TypeScript

\- Backend: Node.js, Express

\- Database: PostgreSQL, Prisma

\- Data: 서울 공공 상권/유동인구/매출 데이터

\- AI: 생성형 AI 기반 마케팅 콘텐츠 생성 예정



\## 주요 기능



\### 현재 기반 기능



\- 서울 공공 상권 데이터 기반 상권 추천

\- 업종, 시간대, 타깃 연령 기반 추천 점수 계산

\- 추천 이유 및 데이터 신뢰도 설명

\- 상권 비교 및 저장 기능



\### MVP 개발 예정 기능



\- AI 홍보 문구/SNS 콘텐츠 생성

\- 허위·과장 표현 방지 기준 적용

\- 샘플 관광 데이터 기반 관광 연계 추천 카드

\- 모바일 화면 점검

\- 발표용 시연 시나리오 정리



\## 팀원 역할



| 이름 | 역할 | 주요 담당 |

|---|---|---|

| 오준수 | Tech Lead / Reviewer | 기존 코드 구조 안내, 기술 방향, 코드 리뷰, 배포 확인 |

| 권세현 | AI Marketing Content Owner | AI 마케팅 콘텐츠 생성, 프롬프트, 허위·과장 표현 방지 기준 |

| 유현석 | Tourism Linkage Owner | 샘플 관광 데이터, 관광 연계 추천 카드 |

| 김태형 | QA / Docs / Presentation | 요구사항 체크리스트, 테스트, README, 발표/시연 자료 |



\## 실행 방법



\### Backend



```bash

cd backend

npm install

npm run prisma:generate

npm start



```



DB 사용 시:



```bash

docker compose up -d

cd backend

npm run prisma:migrate

npm run db:seed

npm start

```



\### Frontend



```bash

cd frontend

npm install

npm run dev

```



기본 접속 주소:



```text

http://localhost:5173

```



\## 참고



\- `notice.md`: 산업체 실습 프로젝트 운영 안내

\- `PROJECT\_DEVELOPMENT\_SUMMARY.md`: 기존 상권 추천 기반 구조 정리

