# ASSETS — 교체 후보 무료 에셋 (아직 내려받지 않음)

2026-12-07 공식 배포 페이지에서 이용 조건을 확인했다. **내려받기는 사용자 허락을 받은 뒤에만** 한다. 넣게 되면 파일별로 아래 표에 경로를 채우고 CREDITS.md로 옮긴다.

| 후보 | 공식 페이지 | 라이선스(페이지 표기) | 내용 | 형식·크기 | 상태 |
|---|---|---|---|---|---|
| Quaternius — Toon Shooter Game Kit (2022-12) | https://quaternius.com/packs/toonshootergamekit.html | CC0, "개인·상업 프로젝트 무료" | 17가지 동작이 있는 캐릭터, 적, 총, 환경 (모델 74개) | glTF·FBX·OBJ·Blend. 페이지의 다운로드 → Google Drive 폴더. 캐릭터 glTF 3개(Character_Soldier / Character_Hazmat / Character_Enemy) 각 2.2MB 확인 | 미다운로드 |
| Quaternius — Ultimate Modular Men Pack (2022-02) | https://quaternius.com/packs/ultimatemodularcharacters.html | CC0, "개인·상업 프로젝트 무료" | 캐릭터 11종, 동작 24개 | glTF 등, 크기 미확인 | 미다운로드 |
| Kenney — Blaster Kit (v2.1, 2025-07) | https://kenney.nl/assets/blaster-kit | CC0 | 총·과녁 등 40개 | 페이지 표기 없음 | 미다운로드 |
| Kenney — City Kit (Suburban) (v2.0, 2025-04) | https://kenney.nl/assets/city-kit-suburban | CC0 | 건물·소품 40개 | 페이지 표기 없음 | 미다운로드 |

## 넣을 때 할 일
1. three.js r128과 함께 쓰려면 `GLTFLoader.js`(같은 PC 말랑 프로젝트에 r128용 사본 있음)를 `vendor/`에 추가.
2. 캐릭터 동작 이름(예: 달리기·조준·사격)을 파일에서 직접 확인한 뒤 `src/models.js`의 코드 동작을 대신하도록 연결.
3. 휴대폰 용량을 생각해 필요한 파일만 넣는다(캐릭터 1~2종).
4. 이 표에 실제 파일 경로·크기를 적고 CREDITS.md에 옮긴다.
