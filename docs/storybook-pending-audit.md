# 동화책 검수 후속 · 연결 학습과 학습지 사진

## 처리 상태

| 항목 | 확인 결과 | 다음 확인 |
|---|---|---|
| 보호자 계정·아동 기기 | Firebase 에뮬레이터에서 보호자 프로필 선택, 아동 전용 토큰, 다른 계정 접근 차단, 연결 해제를 확인했다. | 운영 프로젝트에서 이메일과 비밀번호 로그인, 인증 메일을 검수한다. |
| 추가 학습 시간 | 숫자 종이공에서 30분 소진 후 요청, 보호자의 10분 승인, 아동의 ‘더 하기’, 같은 문제 복원을 두 브라우저에서 확인했다. 중복 승인, 기기 경합, 답안 재전송, 자정 경계는 API로 검수했다. | 첫 적용 장면은 숫자 종이공이다. 다른 수학·국어 장면 연결과 게스트 진도 이전은 후속이다. |
| Firebase 푸시 | 승인 요청과 알림 작업이 같은 트랜잭션에 저장되고 트리거가 에뮬레이터에서 처리된다. 보호자 화면에 알림 등록·해제와 수신 워커를 추가했다. | 운영 VAPID 공개 키, HTTPS 브라우저와 실제 FCM 전송을 검증한다. |
| 의사 첫 문항과 쉬운 후속 | Chromium에서 8−2의 6명·2명, 5−1의 4명·1명, 키보드 포커스, 정답을 미리 밝히지 않는 힌트, 정적 장면과 이어 풀기를 다시 확인했다. | 실제 화면 낭독기와 교육·출처 검토는 후속이다. |
| 학습지 사진 | 국어 고치기 1·2 학생용 코드를 확인하고, 네 모서리로 사진을 보정해 답안 칸을 나눈다. 합성 사진 시험 12개를 통과했다. | 실제 기기로 성인이 쓴 한글의 오인식과 판정 보류 기준을 검증한 뒤 자동 채점 범위를 정한다. 틀린 글자 찾기와 수학 표시 판독은 후속이다. |

오프라인 숙제와 기존 정규 게스트 학습은 기기 내 저장을 사용한다. 사진 검수 도구는 로컬에서 실행하고 칸 이미지가 필요하면 지정한 새 폴더에 PNG를 생성한다.

## Firebase 에뮬레이터

Node.js 22와 Java가 필요하다. Firebase CLI는 합성 프로젝트 `demo-storybook`을 사용한다.

```sh
npm --prefix firebase/functions ci
firebase emulators:start --config firebase/firebase.json --project demo-storybook --only auth,firestore,functions
```

다른 터미널에서 API 검수와 로컬 화면을 실행한다.

```sh
node firebase/functions/check-emulator.mjs
npm run dev
```

Auth 에뮬레이터에서 이메일 인증을 마친 테스트 보호자 계정을 만든 뒤 `/storybook/guardian/?emulator=1`을 연다. 보호자 화면에서 아동 프로필을 만들고 학습에 사용할 별도 브라우저에서 `/storybook/connected/?emulator=1`을 연다. API 검수는 루프백의 합성 계정으로 실행된다.

## 운영 프로젝트 연결

대상 프로젝트는 `studygame-push`, 프로젝트 번호는 `1089794291633`이다. Functions는 서울 리전으로 설정했다.

- 권한이 있는 계정에서 이메일/비밀번호 로그인과 Firestore를 준비한다. [Authentication](https://console.firebase.google.com/project/studygame-push/authentication/providers)
- 웹 앱 공개 구성 및 Web Push 인증서의 공개 VAPID 키를 확인한다. `public/storybook/firebase-config.js`에는 웹 앱 공개 구성과 `vapidKey`만 넣는다. [프로젝트 설정](https://console.firebase.google.com/project/studygame-push/settings/general) · [Cloud Messaging](https://console.firebase.google.com/project/studygame-push/settings/cloudmessaging)
- 운영 Functions와 Firestore Rules를 배포하기 전에 기존 규칙과 리소스를 대조한다. 다른 앱이 접근하는 문서가 있다면 규칙을 합쳐 검증한다. Functions의 실행 서비스 계정에서 Firebase Auth의 아동 커스텀 토큰을 발급할 수 있어야 한다.
- GitHub Pages HTTPS에서 인증과 실제 FCM 알림을 확인한다. 보호자가 알림 권한을 거절한 상태에서도 요청함 갱신을 확인한다.

연결 화면은 웹 앱 설정을 채울 때 활성화된다. Firebase 서버 배포에는 프로젝트 관리자 권한이 필요하다.

## 학습지 사진

Python용 Pillow·NumPy·SciPy와 Tesseract 영어 데이터가 필요하다. 테스트는 PyMuPDF도 사용한다.

```sh
python -B tools/worksheet-photo/check.py
python -B tools/worksheet-photo/crop.py /path/to/student-page.jpg /path/to/new-crops --worksheet KOR-G1-HW-01
```

기준 PDF 해시, 학생용과 정답지 구별, 양식 불일치, 기울어진 사진, 모서리나 코드 누락을 검증한다. 템플릿에는 답안 칸 좌표와 양식 정보가 들어 있다.
