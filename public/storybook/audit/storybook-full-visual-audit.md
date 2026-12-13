# 꿈을 접는 동화책 전체 화면 시각검증 목록

## 화면에 들어올 때 재생

홈이 숨겨진 상태에서 열리거나 풀던 문제를 다시 열면 자동 재생이 생략되는 경우를 확인했습니다. 이제 앱이 보이고 그림이 화면 안에 들어오면 홈의 직업 캐릭터, 우체국의 초대장, 수학·국어 문항의 종이 소품이 움직입니다. 우체국의 ‘장면 다시 보기’는 그림 바로 아래에서 선택할 수 있습니다. 기기에서 동작 줄이기를 켜면 문제를 푸는 데 필요한 그림과 안내를 정적으로 보여 줍니다.

서비스 워커가 동작하는 Chromium에서 녹화했습니다. [자동 재생 검수 영상](media/storybook-visible-entry.mp4)

## 종이접기 동작 재검수

이전 공개본에서는 홈이 정적이었고, 저장한 완료 문항을 다시 풀 때 우체국과 일반 문항의 첫 애니메이션이 생략됐습니다. 홈의 종이 캐릭터가 바닥에서 일어나고, 우체국 초대장이 한 장씩 열리도록 보완했습니다. 초대장 뺄셈에서는 봉투가 펼쳐지며 오른쪽 칸으로 이동합니다. 일반 문항의 셀 물건과 낱말·글자 카드도 접힘선을 축으로 펼쳐집니다.

당시 검수에서는 이미 푼 문제를 다시 풀면 첫 동작을 재생했고, 풀던 문항을 이어 열 때는 ‘장면 다시 보기’를 선택해 동작을 볼 수 있었습니다. [종이접기 동작 재검수 영상](media/storybook-fold-recheck.mp4)

## 애니메이션 시각검수

종이접기 설계는 새 문제를 열면 장면이 한 번 움직이고, 저장한 문제를 다시 열면 마지막 장면을 바로 보여 주도록 정합니다. 이전 공개본에서는 우체국과 일반 문항의 첫 장면이 정적이어서 사용자가 다음 단계로 가거나 정답을 제출하기 전까지 움직임을 볼 수 없었습니다. [종이접기 시각화 설계](https://github.com/jflakeee/study_game_research/blob/main/design/grade-1-papercraft-visual-review.md)

| 검수 항목 | 처리 및 재검수 결과 |
|---|---|
| 수학·국어 54문항 | 새 문항에서 셀 물건, 수 모형, 낱말 그림, 고칠 글자와 순서 카드가 움직입니다. 더하기는 두 번째 묶음의 물건이 가운데로 모이는 동작을, 빼기는 옮긴 물건의 이동 경로를 보여 줍니다. |
| 우체국·광장·숫자 종이공 | 초대장을 한 장씩 강조합니다. 세기 문제의 답을 고르면 3초 뒤 결과를 표시합니다. 결과를 3초간 보여 준 뒤 초대장이 자동으로 이동합니다. 광장에서는 직업별 물건, 숫자공에서는 멈춘 수만큼 종이등이 움직입니다. |
| 미니게임 11개 | 짝짓기·순서·자리 맞추기, 길 찾기, 틀린 그림, 같은 그림 모으기, 북 박자, 신호 맞추기, 집꾸미기·옷입히기·화장에서 실제 조작에 맞는 그림의 움직임을 확인했습니다. |
| 정적 보기와 다시 보기 | 새로고침하면 저장된 결과를 정적으로 보여 줍니다. 우체국과 일반 문항의 ‘장면 다시 보기’는 시각 효과만 재생합니다. 기기의 동작 줄이기 설정도 Chromium으로 확인했습니다. |

Chromium에서 54개 문항을 320px로 열었고 대표 흐름은 모바일 390px에서, 우체국의 움직임은 데스크톱 1440px에서도 확인했습니다. 영상은 애니메이션을 처음 배포했을 때 녹화한 브라우저 화면입니다. [검수 영상](media/storybook-motion-check.mp4)

## 후속 처리 결과

동화책 홈에 앱 설치 기능을 추가했습니다. 학습 화면에서 전체화면을 켜고 해제할 수 있고, 연습 화면의 ‘한번’ 버튼을 제거했습니다.

아래는 후속 배포에서 수정한 항목입니다. 이전 검수 결과와 당시 PDF·CSV는 이력으로 함께 제공합니다.

[보호자 요청함](../guardian/) · [아동 연결 화면](../connected/)

| 검수 항목 | 처리 및 재검수 결과 |
|---|---|
| 그림 빼기 놀이 | 스크립트 초기화 오류를 수정했습니다. 세기·더하기·비교·빼기 전환과 정답 제출을 확인했습니다. 320px에서 가로 넘침이 사라졌고 모드 버튼 높이는 44px 이상입니다. |
| 종이에 쓰는 국어 | 파일 선택 영역을 카드 폭에 맞췄습니다. 인쇄 안내·쓰기 진행·사진 미리보기 상태가 320px에서 가로로 넘치지 않습니다. |
| 수학·국어 54문항 | 7개 장소의 종이접기 배경을 연결했습니다. 수학에서는 편지·이름표·종이배 등 문제별 물건, 열 개 묶음과 낱개, 빈 상자를 구분합니다. 국어에서는 낱말 소품, 글자 교정 안내문, 행동 그림과 순서 카드를 표시합니다. |
| 직업 선택과 광장 이야기 | 의사·교사·친구 선택 그림과 종이 인물, 진료소·안내소 배경을 적용했습니다. 축제 2장에는 직업별 새 문장과 입구 장면을 연결했습니다. |
| 숫자공과 종이등 | 공으로 정한 수만큼 종이등이 이동합니다. 짝짓기·순서·자리 맞추기에서 종이등 묶음이 선택한 자리로 옮겨집니다. |
| 방향·관찰·박자·타이밍 | 캐릭터 이동, 종이 소품 두 장면 비교, 같은 조각을 붙이는 깃발, 둥 박자에 움직이는 북, 올라가는 신호 깃발과 종이등을 추가했습니다. |
| 집꾸미기·옷입히기·화장 | 안내소 창, 인형의 머리·몸·발, 왼쪽·오른쪽 볼에 고른 조각을 배치하는 미리보기를 추가했습니다. |
| 연결 학습과 사진 검수 | 보호자 요청함과 아동 연결 화면을 게시했습니다. 로그인과 승인·푸시는 Firebase 서버 연결 후 이용할 수 있습니다. 손글씨 자동 채점은 후속 검수 항목입니다. |

수정 화면은 Chromium에서 320px과 1440px로 재검수했습니다. 사진 미리보기에는 테스트용 합성 이미지를 사용했습니다.

## 최초 검수 기록

아래 내용과 첨부 PDF·CSV는 최초 배포본을 검수한 결과입니다.

**종합 판정 · 부분 구현.** 동화책 공개 HTML 11개, 별도 공개 게임 2개, 화면 상태 45개를 대조했습니다. 화면 판정은 충족 19, 부분 23, 오류 1, 참고 2입니다. 온라인 문항 54개와 인쇄 양식 4종 8쪽도 모두 열어 확인했습니다. [공개 동화책](https://jflakeee.github.io/study_game/storybook/)

공개 빌드 `72387d15a235`과 설계 `c8f71bc6b5f7`을 기준으로 삼았습니다. [공개 빌드](https://github.com/jflakeee/study_game/commit/72387d15a23528291b62acd5ae744382d12ed79f) · [배포 기록](https://github.com/jflakeee/study_game/actions/runs/48485709276) · [설계 범위](https://github.com/jflakeee/study_game_research/blob/c8f71bc6b5f79dc7343de72792e33a1f1cea206f/design/grade-1-implementation-plan.md)

## 우선 확인할 차이

- **별도 공개 그림 빼기 놀이가 동작하지 않습니다.** 브라우저에 `Identifier 'theme' has already been declared`가 기록됐고, ‘더하기’를 눌러도 문제가 바뀌지 않았습니다. 모바일 320px에서 콘텐츠 너비는 701px로 381px이 넘쳤고, 모드 버튼 높이는 42px였습니다. [그림 빼기 놀이](https://jflakeee.github.io/study_game/visual-subtraction/)
- **문제 상황별 종이접기 그림·애니메이션 범위가 부족합니다.** 온라인 문항 54개 중 장면 배경 또는 전용 종이 소품이 실제 표시된 문항은 3개였습니다. 수학 32개 중 31개가 공통 수량 도형을 쓰고, 국어 대부분은 이모지·글자·카드 중심입니다. 54개는 문항 목록 기준이며 별도 우체국 입문, 광장 이야기, 미니게임의 삽화는 화면별 목록에 포함했습니다. [종이접기 시각화 설계](https://github.com/jflakeee/study_game_research/blob/c8f71bc6b5f79dc7343de72792e33a1f1cea206f/design/grade-1-papercraft-visual-review.md)
- **‘종이에 쓰는 국어’가 좁은 화면에서 넘칩니다.** 인쇄 안내, 쓰기 중, 사진 미리보기 세 상태 모두 모바일 320px에서 콘텐츠 너비가 342px입니다. [국어 종이 학습](https://jflakeee.github.io/study_game/storybook/korean.html)
- **직업과 동화 상황은 이어지지만 캐릭터 시각화가 부족합니다.** 교사 종이등 장면에는 축제 삽화가 적용됐습니다. 의사 대기실과 종이 마을 친구의 움직임은 기본 도형이며, 길 찾기·틀린 그림·박자·신호·꾸미기는 주로 격자, 기호 또는 자리표로 표현됩니다. [직업 이야기 설계](https://github.com/jflakeee/study_game_research/blob/c8f71bc6b5f79dc7343de72792e33a1f1cea206f/design/grade-1-career-story-and-rewards.md)
- **보류 범위**에는 보호자 계정 연결, 추가 시간 승인과 관련 Firebase 푸시, 학습지 사진 인식·자동 채점이 있습니다. 사진 선택과 기기 안에서의 미리보기는 작동합니다. 인쇄 국어 양식의 ‘이 대화에 사진을 첨부’ 문구는 외부 대화에 관한 안내입니다. [미처리 작업](https://github.com/jflakeee/study_game_research/blob/c8f71bc6b5f79dc7343de72792e33a1f1cea206f/design/grade-1-open-design-and-implementation-backlog.md) · [게스트 구현 범위](https://github.com/jflakeee/study_game_research/blob/c8f71bc6b5f79dc7343de72792e33a1f1cea206f/design/grade-1-implementation-plan.md)

## 화면별 목록

**충족**은 해당 상태의 표기와 검수한 대표 동작이 설계와 일치함을 뜻합니다. **부분**은 활동이 열리지만 장면, 캐릭터, 피드백 등의 요구가 남았음을 뜻합니다. **오류**는 조작 또는 화면이 깨진 상태이며, **참고**는 별도 공개 게임이나 개발용 진입점입니다. 번호는 캡처 PDF 쪽수입니다.

### 공개 게임과 동화책 입구

| 화면 | 판정 | 확인 결과 | 근거 |
|---|---|---|---|
| 공개 게임 플레이 | 참고 | 지식 탐험대의 학년, 기본 문제, 동화책 진입 링크가 표시됩니다. 동화책과 별도인 공개 게임입니다. | 2쪽 · [화면](https://jflakeee.github.io/study_game/) |
| 공개 그림 빼기 놀이 | 오류 | 초기화 중 theme 중복 선언 오류가 발생합니다. ‘더하기’를 눌러도 문제가 바뀌지 않습니다. 320px에서 화면 너비가 701px이고 모드 버튼 높이는 42px입니다. | 3쪽 · [화면](https://jflakeee.github.io/study_game/visual-subtraction/) |
| 동화책 · 첫 방문 | 부분 | 의사·교사·종이 마을 친구 선택과 오늘의 과목 안내가 있습니다. 선택 화면은 텍스트 버튼 위주이며 종이접기 직업 캐릭터 그림이 없습니다. | 4쪽 · [화면](https://jflakeee.github.io/study_game/storybook/index.html) |
| 동화책 · 수학 선택 | 충족 | 수학 둘러보기에서 개수 세기 입문으로 연결됩니다. | 5쪽 · [화면](https://jflakeee.github.io/study_game/storybook/index.html?subject=math) |
| 동화책 · 국어 선택 | 충족 | 국어 둘러보기에서 받침 없는 낱말로 연결됩니다. | 6쪽 · [화면](https://jflakeee.github.io/study_game/storybook/index.html?subject=korean) |
| 활동 모아보기 | 충족 | 동화, 미니게임, 수학·국어 개념이 나열되고 잠긴 항목에는 선행 진도를 안내합니다. | 7쪽 · [화면](https://jflakeee.github.io/study_game/storybook/index.html?view=activities) |

### 하루 학습과 우체국

| 화면 | 판정 | 확인 결과 | 근거 |
|---|---|---|---|
| 기본 수학 · 초대장 세기 | 충족 | 종이 우체국과 초대장이 표시되고 문제를 열면 자동으로 학습을 시작합니다. ‘학습 시작’, ‘잠깐 쉬기’, ‘이어서 하기’ 버튼은 보이지 않습니다. | 8쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=practice) |
| 기본 수학 · 자동 이동 뺄셈 | 충족 | 첫 정답 뒤 ‘다음’을 누르면 별도의 보내기 버튼 없이 초대장이 자동으로 이동합니다. ‘한번’ 및 정적 장면 선택을 확인했습니다. | 9쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=practice) |
| 하루 한 과목 · 국어 전환 제한 | 충족 | 수학 문제를 열어 오늘 과목을 정한 뒤 국어로 들어가면 과목 전환이 제한됩니다. | 10쪽 · [화면](https://jflakeee.github.io/study_game/storybook/lesson.html?concept=letter-open) |
| 하루 30분 · 종료 안내 | 충족 | 테스트 시간을 30분 소진 상태로 만들어 확인했습니다. 진입한 활동에서 종료 안내를 표시하고 조작을 막습니다. | 11쪽 · [화면](https://jflakeee.github.io/study_game/storybook/festival-timing.html) |
| 오늘 요약 · 첫 방문 | 충족 | 기록이 없는 날의 안내와 동화책 복귀 링크가 표시됩니다. | 12쪽 · [화면](https://jflakeee.github.io/study_game/storybook/index.html?view=summary) |
| 오늘 요약 · 한 문제 완료 | 충족 | 입문 한 문제 완료 후 요약에 과목, 진도, 마친 활동과 10 XP가 나타납니다. | 13쪽 · [화면](https://jflakeee.github.io/study_game/storybook/index.html?view=summary) |

### 광장 이야기와 장면 점검

| 화면 | 판정 | 확인 결과 | 근거 |
|---|---|---|---|
| 광장 이야기 · 선행 학습 안내 | 충족 | 선행 진도에 도달하기 전 직업별 문제는 잠기고 개수 세기 입문 경로를 안내합니다. | 14쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=festival) |
| 광장 이야기 · 직업 선택 | 부분 | 의사·교사·친구의 직업별 이야기로 진입합니다. 선택지는 텍스트 버튼으로 표시됩니다. | 15쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=festival) |
| 광장 이야기 · 교사 종이등 | 충족 | 교사가 축제 길에 종이등을 다는 상황, 등 9개 중 3개가 옮겨지는 장면과 뺄셈이 연결됩니다. | 16쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=festival) |
| 광장 이야기 · 의사 대기실 | 부분 | 대기실 8명 중 2명이 이동하고 남은 사람을 셉니다. 진료실의 종이접기 배경과 직업 캐릭터 그림이 빠져 있습니다. | 17쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=festival) |
| 광장 이야기 · 종이 마을 친구 | 부분 | 토큰 이동과 뺄셈은 연결됩니다. 토큰과 두 영역이 기본 도형으로만 표시됩니다. | 18쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=festival) |
| 광장 이야기 · 그림 보관표 | 충족 | 빈칸 세 개와 남은 등 여섯 개가 표에 표시되고 물체 장면으로 돌아갈 수 있습니다. | 19쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=festival) |
| 광장 이야기 · 결말 | 충족 | 정답 뒤 길이 밝혀진 결말과 추가 연습, 다음 장, 다른 직업으로 다시 읽기 진입이 나타납니다. | 20쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=festival) |
| 광장 이야기 · 2장 | 부분 | 직업을 이어서 2장으로 이동하고 새 수 조합이 나옵니다. 확인한 교사 2장은 1장 광장 배경과 도입 문장을 재사용합니다. | 21쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=festival) |
| 광장 이야기 · 다시 읽기 | 충족 | 완료 장을 읽기 상태로 열면 결말이 표시됩니다. | 22쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=festival&read=1) |
| 의사 첫 장 검토 | 부분 | 검토용 표시와 의사 1장 장면이 열립니다. 진료소 시각 표현은 기본 인물 도형입니다. | 23쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=doctor-review) |
| 합성 장면 점검 모드 | 참고 | 합성 토큰의 처음·옮기기·결과를 조작하는 개발용 별도 화면입니다. | 24쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html) |

### 수량·방향·꾸미기 미니게임

| 화면 | 판정 | 확인 결과 | 근거 |
|---|---|---|---|
| 숫자 종이공 · 회전과 멈추기 | 부분 | 공을 돌리고 멈추면 나온 수만큼 토큰이 옮겨지고 문제와 선택지가 표시됩니다. 초대장·등 등 상황 소품 대신 공통 토큰을 씁니다. | 25쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=ball) |
| 숫자 종이공 · 숫자 카드 | 부분 | 시간 조작 없이 숫자 카드를 고르는 방법과 그 수에 맞는 문제가 작동합니다. 상황별 종이접기 소품은 빠져 있습니다. | 26쪽 · [화면](https://jflakeee.github.io/study_game/storybook/practice.html?mode=ball) |
| 종이등 짝짓기 | 충족 | 배경과 종이등 묶음이 있으며 숫자와 묶음을 맞추면 1/3과 성공 피드백이 표시됩니다. | 27쪽 · [화면](https://jflakeee.github.io/study_game/storybook/lantern-matching.html) |
| 종이등 순서 맞추기 | 부분 | 적은 수부터 놓을 때 첫 자리가 채워집니다. 배경은 빈 카드이며 종이등 묶음만 표시됩니다. | 28쪽 · [화면](https://jflakeee.github.io/study_game/storybook/lantern-matching.html?mode=order) |
| 종이등 자리 맞추기 | 부분 | 자리의 수와 맞는 묶음을 고르면 선택한 자리가 채워집니다. 실제 안내판 장면 대신 자리표로 표시됩니다. | 29쪽 · [화면](https://jflakeee.github.io/study_game/storybook/lantern-matching.html?mode=placement) |
| 길 찾기 · 방향 전환 | 부분 | 회전 방향과 다음 칸을 안내하고 누르면 격자에서 화살표가 이동합니다. 종이 마을 배경과 움직이는 캐릭터가 없습니다. | 30쪽 · [화면](https://jflakeee.github.io/study_game/storybook/paper-route.html) |
| 틀린 그림 찾기 | 부분 | 두 화면의 다른 세 위치를 찾는 구조가 있습니다. 두 화면이 동화 삽화 대신 기호판으로 표시됩니다. | 31쪽 · [화면](https://jflakeee.github.io/study_game/storybook/festival-differences.html) |
| 틀린 그림 · 찾기 표시 | 부분 | 정답 칸에 ‘찾았어요’와 1/3이 표시됩니다. 일부 설명에 ‘세 개으로’라는 오타가 있습니다. | 32쪽 · [화면](https://jflakeee.github.io/study_game/storybook/festival-differences.html) |
| 같은 그림 세 개 모으기 | 부분 | 견본과 같은 조각을 세 개 고르는 흐름이 있습니다. 물건이나 그림 대신 도형 판으로 표시됩니다. | 33쪽 · [화면](https://jflakeee.github.io/study_game/storybook/festival-differences.html?mode=collect) |
| 같은 그림 · 모은 표시 | 부분 | 마름모를 누르면 ‘모았어요’와 1/3이 표시됩니다. 축제 깃발에 붙는 장면은 이 화면에서 보이지 않습니다. | 34쪽 · [화면](https://jflakeee.github.io/study_game/storybook/festival-differences.html?mode=collect) |
| 축제 북 박자 맞추기 | 부분 | 둥·쉼 네 칸을 맞추고 10 XP를 받았습니다. 검수 화면은 패턴 버튼 중심이며 북 연주 장면이 없습니다. | 35쪽 · [화면](https://jflakeee.github.io/study_game/storybook/festival-rhythm.html) |
| 종이등 신호 맞추기 | 부분 | 신호 상태에 종이등을 올리면 1/3으로 갱신됩니다. 손을 드는 친구와 길에 등을 다는 장면은 안내 문구로 표현됩니다. | 36쪽 · [화면](https://jflakeee.github.io/study_game/storybook/festival-timing.html) |
| 축제 안내소 집꾸미기 | 부분 | 안내소의 네 창에 종이등을 배치할 수 있습니다. 완성되는 동화책 안내소 대신 기본 실루엣과 자리표로 표현됩니다. | 37쪽 · [화면](https://jflakeee.github.io/study_game/storybook/decorate.html?mode=house) |
| 공연 옷입히기 | 부분 | 모자·상의·신발 배치와 색 변경 UI가 있습니다. 옷을 입는 종이 인형 대신 추상 실루엣과 자리표가 보입니다. | 38쪽 · [화면](https://jflakeee.github.io/study_game/storybook/decorate.html?mode=clothes) |
| 종이 인형 화장 | 부분 | 왼쪽과 오른쪽 볼 위치에 다른 조각을 놓을 수 있습니다. 종이 인형 얼굴과 그 위에 붙는 모습보다 슬롯이 중심입니다. | 39쪽 · [화면](https://jflakeee.github.io/study_game/storybook/decorate.html?mode=makeup) |

### 복습·국어·오프라인 숙제

| 화면 | 판정 | 확인 결과 | 근거 |
|---|---|---|---|
| 수학 · 개수 세기 복습 | 충족 | 복습일 조건을 준비한 뒤 이전 개수 세기 문제와 오늘 복습 건너뛰기를 확인했습니다. | 40쪽 · [화면](https://jflakeee.github.io/study_game/storybook/lesson.html?concept=count-small&review=1) |
| 국어 · 이전 진도 복습 | 충족 | 복습일 조건을 준비한 뒤 이전 국어 문항과 오늘 복습 건너뛰기를 확인했습니다. | 41쪽 · [화면](https://jflakeee.github.io/study_game/storybook/lesson.html?concept=letter-open&review=1) |
| 국어 교정 · 완료 | 충족 | 틀린 글자 선택 → 고칠 글자 선택 → 정답과 10 XP가 표시됩니다. 공연 무대 배경도 확인했습니다. | 42쪽 · [화면](https://jflakeee.github.io/study_game/storybook/lesson.html?concept=letter-correction&item=letter-correction-stage) |
| 국어 종이 학습 · 인쇄와 사진 미리보기 | 부분 | 국어 인쇄 양식 3종, 학생용·정답용 쪽 안내, 사진 선택 입구가 표시됩니다. 320px에서 페이지가 오른쪽으로 22px 넘칩니다. | 43쪽 · [화면](https://jflakeee.github.io/study_game/storybook/korean.html) |
| 국어 종이 학습 · 쓰기 진행 | 부분 | 실물 종이에 쓰는 활동의 ‘쓰기 시작’과 진행 중 ‘다 썼어요’가 표시됩니다. 이 동작은 화면 문제 자동 시작과 구분됩니다. 320px에서 페이지가 오른쪽으로 22px 넘칩니다. | 44쪽 · [화면](https://jflakeee.github.io/study_game/storybook/korean.html) |
| 국어 종이 학습 · 합성 사진 미리보기 | 부분 | 합성 학습지 이미지가 화면에 표시되고 닫을 수 있습니다. 글자 인식과 채점은 보류 상태입니다. 320px에서 페이지가 오른쪽으로 22px 넘칩니다. | 45쪽 · [화면](https://jflakeee.github.io/study_game/storybook/korean.html) |
| 별도 오프라인 숙제 | 충족 | 별도 숙제에 PDF 4종과 브라우저 완료 체크가 있습니다. 동일 배포본을 오프라인으로 전환한 뒤 재진입과 체크 저장을 확인했습니다. | 46쪽 · [화면](https://jflakeee.github.io/study_game/storybook/homework.html) |

## 온라인 문항 54개

수학 32개와 국어 22개를 문항별 주소로 열어 배포 목록과 문제 문구, 선택지 및 교정 글자 칸을 대조했습니다. 이 중 사지선다는 종이등 뺄셈 1개입니다. 모바일 캡처에서 같은 토큰으로 보이는 경우와 상황별 종이 소품이 구분되는 경우를 문항별 CSV에 표시했습니다. [문항 설계](https://github.com/jflakeee/study_game_research/blob/c8f71bc6b5f79dc7343de72792e33a1f1cea206f/design/grade-1-question-catalog-and-release.md)

| 과목 | 개념 | 문항 수 | 시각 표현 |
|---|---|---:|---|
| 수학 | 1~5개 세기 | 3 | 장소와 물건 이름은 바뀌고 같은 토큰으로 표시됩니다. |
| 수학 | 수량과 숫자 연결 | 8 | 표, 종이별, 이름표를 같은 토큰으로 표시합니다. |
| 수학 | 9까지의 수와 크기 비교 | 8 | 개수와 크기 비교가 다른 장소에 배치되며 공통 토큰을 씁니다. |
| 수학 | 모아 세기 | 3 | 두 묶음과 더하기 기호는 표시되며 물건이 합쳐지는 장면은 없습니다. |
| 수학 | 옮긴 뒤 남은 수 | 6 | 사지선다 한 문항에 종이등 장면이 보입니다. 나머지 다섯 문항은 공통 토큰으로 구분합니다. |
| 수학 | 열 개 묶음과 낱개 | 3 | 낱개 도형은 보이나 열 개 묶음은 글자로 표시됩니다. |
| 수학 | 아무것도 없을 때 0 | 1 | 내용이 없는 상태는 표현되지만 문제 속 빈 상자 그림은 없습니다. |
| 국어 | 받침 없는 낱말 | 8 | 8문항 모두 이모지 단서가 표시됩니다. |
| 국어 | 받침 있는 낱말 | 6 | 5문항에 이모지 단서가 있고 1문항은 문장으로 설명합니다. |
| 국어 | 문장과 그림 연결 | 5 | 3문항은 이모지 선택, 2문항은 글자로 두 행동의 순서를 고릅니다. |
| 국어 | 틀린 글자 찾고 고치기 | 3 | 공연 무대와 입구 2문항에 배경이 있고 1문항은 종이 글자 카드만 표시됩니다. |

## 인쇄 양식 4종

공개 PDF의 학생용 문제와 보호자용 정답을 렌더링해 확인했습니다. A4 형태, 답안 칸과 그림을 점검했습니다. 실물 인쇄 품질은 이번 검수 범위에 포함하지 않았습니다.

| 양식 | 확인 사항 | 근거 |
|---|---|---|
| 국어 · 틀린 글자를 바르게 써요 2 | 고쳐 쓸 낱말의 글자 칸, 촬영용 모서리 표시, 보호자 정답을 확인했습니다. | 56쪽 · [원본 PDF](https://jflakeee.github.io/study_game/storybook/worksheets/grade-1-korean-correction-02.pdf) |
| 국어 · 틀린 글자를 바르게 써요 | 고쳐 쓸 낱말의 글자 칸, 촬영용 모서리 표시, 보호자 정답을 확인했습니다. | 57쪽 · [원본 PDF](https://jflakeee.github.io/study_game/storybook/worksheets/grade-1-korean-correction.pdf) |
| 국어 · 틀린 글자를 찾아요 | 틀린 글자에 동그라미 치는 칸과 보호자용 위치·낱말 정답을 확인했습니다. | 58쪽 · [원본 PDF](https://jflakeee.github.io/study_game/storybook/worksheets/grade-1-korean-find-the-wrong-letter.pdf) |
| 수학 · 종이 마을에서 남은 수를 찾아요 | 개수 세기·남은 수 문제, 숫자 쓰기 칸과 보호자용 계산 설명을 확인했습니다. | 59쪽 · [원본 PDF](https://jflakeee.github.io/study_game/storybook/worksheets/grade-1-storybook-math-01.pdf) |

## 검수 조건

- 공개 배포 파일을 Chromium에서 모바일 320px과 데스크톱 1440px으로 열었습니다. 동화책에서 가로 넘침이 확인된 곳은 ‘종이에 쓰는 국어’입니다. 검사한 동화책 활성 버튼은 44px 기준을 충족했고 온라인 문항 54개 모두 두 화면 너비에서 가로로 넘치지 않았습니다. 실제 휴대전화·스크린리더·학생 사용 환경은 별도 검증이 필요합니다.
- 실제 버튼으로 대표 흐름을 재현했습니다. 선행 진도·복습일과 30분 소진 상태는 테스트 기록으로 만들었습니다. 자동 시작은 실제 우체국 진입, 초대장 자동 이동은 첫 정답 후 ‘다음’으로 확인했습니다. [하루 플레이 흐름](https://github.com/jflakeee/study_game_research/blob/c8f71bc6b5f79dc7343de72792e33a1f1cea206f/design/grade-1-storybook-daily-play-flow.md)
- 동일 배포본에서 네트워크 차단 후 숙제 페이지를 다시 열고 체크를 저장했습니다. 학습지 자체의 실물 검사나 실제 어린이의 사진은 사용하지 않았습니다. [오프라인 숙제 설계](https://github.com/jflakeee/study_game_research/blob/c8f71bc6b5f79dc7343de72792e33a1f1cea206f/design/offline-homework.md)
