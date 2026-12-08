# 배그 비교 매니저 — 자동 구현 담당 지시서

이 지시서는 예약 실행(Claude Code 예약 작업)이나 사람이 Claude에게 "지시서대로 해 줘"라고 할 때 쓴다.
목표: 배그 비교 매니저가 만든 **만들 순서 목록**에서 맨 위 1개를 직접 만들어, 시험을 통과하면 `ai-builder` 브랜치에 커밋한다.

## 지킬 것
- 사용자에게 보이는 글과 보고는 모두 한국어.
- 배틀그라운드의 이름·캐릭터·지도·UI·아이콘·소리·코드·상표를 쓰지 않는다. 체계(예: 보급 상자, 탈것)만 참고하고 모양·이름·수치는 직접 만든다.
- 외부 파일을 내려받지 않는다(라이선스 확인 안 된 에셋 금지). 모양은 코드로 만든다.
- `main` 브랜치에 직접 커밋·병합·푸시하지 않는다. `ai-builder` 브랜치에만 커밋하고, **푸시도 하지 않는다**(사람이 확인 후 올린다).
- 한 번에 목록의 1개만 만든다. 휴대폰(화질 낮음)에서도 돌아가게 가볍게.

## 순서
1. `C:\Users\gqeq3\Documents\last_zone` 에서 작업 폴더를 준비한다.
   - `..\last_zone_ai` 작업 트리가 없으면: `git worktree add ..\last_zone_ai -b ai-builder main`
   - 있으면 그 폴더에서 `git rebase main` (충돌이 나면 `git rebase --abort` 하고 보고서에 적고 멈춤)
   - 이후 모든 작업은 `..\last_zone_ai` 안에서 한다.
2. `node tools/bg_manager.js --matches 10` 실행 → `reports/bg-backlog.md` 를 읽는다.
   `reports/bg-skip.txt` 에 적힌 id 는 건너뛰고, 남은 것 중 맨 위 항목을 고른다.
3. 항목의 "만드는 방법"대로 만든다. 끝나면 항목의 **완료 조건**이 참이 되어야 한다
   (예: `!!C.AIRDROP` → `src/config.js` 에 `AIRDROP` 설정이 있고 실제로 게임에서 동작).
   - 조작이 생기면 PC 키와 휴대폰 버튼을 둘 다 만들고, 메뉴 도움말(index.html)에 한 줄 추가.
   - 봇도 새 체계를 쓰거나 피하게 한다(bots.js).
   - 새 파일을 만들면 index.html 스크립트 순서, sw.js 파일 목록·VERSION, tools/make_code_page.js 목록에 넣는다.
   - 가능하면 `tools/play_test.js` 에 이 기능의 시험 1개 이상 추가.
4. 확인
   - `node tools/play_test.js` → 실패 0건이어야 한다.
   - `node tools/bg_manager.js --matches 15` → 그 항목이 '있음'이 되고, 재미 점수가 시작 때보다 5점 넘게 떨어지지 않아야 한다.
   - `npm run code-page` 로 한 파일 판·코드 페이지를 다시 만든다.
5. 통과하면 `ai-builder` 브랜치에 커밋한다 (메시지 예: `배그 비교: 보급 상자 투하 추가`). 끝에 `Co-Authored-By` 줄을 붙인다.
   통과 못 하면 두 번까지 고쳐 보고, 그래도 안 되면 바꾼 것을 모두 되돌리고 그 id 를 `reports/bg-skip.txt` 에 이유와 함께 적는다.
6. `reports/bg-builder-latest.md` 에 한국어로 남긴다: 만든 것, 바꾼 파일, 시험 결과, 체계·품질 충족도 변화, 사람이 직접 해 봐야 할 것.
