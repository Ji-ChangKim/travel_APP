# Android GitHub 빌드 절차

이 문서는 Android 내부 테스트 및 출시용 AAB/APK 산출물을 생성하는 버전 관리·빌드 절차를 정의합니다.

---

## 1. 버전 번호 관리 (`ver.text`)

- 앱의 `versionCode`와 `versionName`은 저장소 루트의 `ver.text`를 단일 기준으로 읽습니다.
- 새 Android 빌드를 생성하기 전에 이미 업로드된 `versionCode`와 중복되지 않도록 `ver.text` 값을 갱신합니다.

---

## 2. 빌드 실행 및 산출물 확인

1. **사전 검사**:
   - `npm run check` 및 `npm run test:release`를 실행해 네이티브 설정, Gradle 연결, 리소스 경로에 오류가 없는지 확인합니다.
2. **GitHub Actions 워크플로 실행 (`.github/workflows/play-internal.yml`)**:
   - 대상 브랜치(`main`), 산출물 형식(`aab` 또는 `apk`), Play Console 자동 제출 여부(`submit_play`)를 지정해 실행합니다.
3. **로컬 산출물 경로**:
   - 이 PC의 로컬 출력 위치는 `I:\002. Project_Service\travel_APP_bulid`입니다. 저장소 기준으로는 `../travel_APP_bulid/`이며, 별도 체크아웃에서는 `TRIPPRINT_BUILD_OUTPUT_DIR`로 같은 경로를 지정할 수 있습니다.
   - Gradle의 `assemble`과 `bundle`을 한 번에 실행하면 APK와 AAB가 같은 빌드 번호를 사용합니다. 성공한 최신 빌드의 산출물은 출력 폴더 최상단에서 열 수 있습니다. 한 형식만 빌드한 경우 그 형식만 최신으로 안내합니다.

## 3. 로컬 검수 자료와 빌드 이력

- `최신-빌드.md`에서 최신 APK·AAB와 해당 빌드의 검수 자료를 엽니다. 새 빌드를 내보내면 이전 APK·AAB는 한국 시간 기준의 빌드 날짜에 따라 `이전-빌드/YYYY-MM-DD/`로 이동합니다.
- `검수/YYYY-MM-DD/빌드명/`에는 빌드 정보, APK·AAB의 SHA-256, 생성된 R8 매핑 파일을 보관합니다.
- 검수 보고서나 화면 캡처를 포함하려면 빌드 전에 `TRIPPRINT_BUILD_QA_DIR`에 자료 폴더를 지정합니다. 그 폴더의 자료가 해당 빌드의 `첨부/`에 들어갑니다.
