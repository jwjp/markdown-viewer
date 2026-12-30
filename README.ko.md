# Markdown Viewer

[English](README.md) | **한국어**

Markdown Viewer는 마크다운 파일을 읽기 전용으로 여는 오픈소스 앱입니다. Windows 설치 프로그램과 브라우저 버전을 제공합니다. 화면은 영어와 한국어를 지원하며, 언어를 고르기 전에는 시스템 언어를 따릅니다. 문서는 기기에서 처리하고 서버로 전송하지 않습니다.

## Windows에 설치

[GitHub Releases](https://github.com/jwjp/markdown-viewer/releases)에서 `-setup.exe` 설치 파일을 받으세요. Windows 10/11과 WebView2가 필요합니다. 설치하면 `.md`, `.markdown` 파일의 **연결 프로그램** 목록에 Markdown Viewer가 추가됩니다. 기존 기본 앱은 유지됩니다. 기본 뷰어로 지정하려면 `.md` 파일을 마우스 오른쪽 버튼으로 클릭한 뒤 **연결 프로그램 → 다른 앱 선택 → Markdown Viewer**를 선택하고 **항상**을 누르세요. 이후 파일을 더블클릭하면 새 뷰어 창에서 열립니다.

현재 설치 파일에는 코드 서명이 없어 Windows SmartScreen 경고가 나타날 수 있습니다. 실행 전에 다운로드 출처를 확인하세요.

## 기능

### 읽기

- 표, 작업 목록, 취소선, 복사 버튼이 있는 코드 강조, `==강조==`, 번호 옆에서 열리는 각주를 포함한 CommonMark
- GitHub 알림과 `> [!info] 제목` 같은 Obsidian 콜아웃
- `$...$`, ``$`...`$``, `$$...$$`, `\(...\)`, `\[...\]`로 쓴 TeX 수식
- `<details>`, `<kbd>`, `<br>`, `<sub>`, 가운데 정렬 문단처럼 자주 쓰는 HTML. 스크립트와 프레임을 비롯한 다른 태그는 텍스트로 표시
- **다이어그램**을 켜면 Mermaid를 그림. 각 그림은 페이지를 읽지 못하는 샌드박스 프레임에서 그림
- 읽는 위치를 따라가는 목차, GitHub와 같은 형식의 제목 링크, 노트 사이 앞/뒤 이동
- 미리보기와 원문 검색. 굵은 글자나 색이 입혀진 코드에 걸친 문구도 찾음
- 글자 크기, 줄 너비, 막대를 숨기는 집중 보기, 인쇄, 시스템·밝음·어두움 테마
- 누르면 확대되는 그림. 화살표 키로 다른 그림으로 이동
- 노트 아래에 줄 수, 글자 수, 단어 수 표시

### 노트 폴더

- 노트 제목, 접을 수 있는 폴더, 태그가 있는 파일 목록. 창으로 돌아오면 새로 고침
- 파일 이름이나 프론트매터 `aliases`로 여는 `[[위키 링크]]`와 일반 상대 경로 마크다운 링크. 포인터를 올리면 노트 미리보기
- 열린 노트의 **연결된 노트**와 **연결한 노트** 목록
- `![[노트]]`, `![[노트#제목]]`으로 다른 노트나 그 절을 본문에 넣기. `![[image.png]]`는 폴더 어디에 있든 이미지를 찾고, `![[image.png|300]]`은 너비를 지정
- **이동**(Ctrl+K)으로 제목, 파일 이름, 태그, 별칭을 찾아 노트 열기. 파일 필터와 함께 한글 초성도 지원해 `ㄱㅅ`로 `검색`을 찾음
- 파일 필터에서 Enter를 누르면 모든 노트의 본문 검색
- 열린 노트의 파일이 디스크에서 바뀌면 스크롤 위치와 검색어를 유지한 채 다시 읽기

프론트매터는 미리보기에서 숨깁니다. `title`, `tags`, `aliases`를 읽으며, 본문에 제목이 없으면 `title`을 제목으로 보여 줍니다. `%%주석%%`과 HTML 주석도 숨깁니다. 원문 보기에는 파일 전체가 그대로 나옵니다.

### 개인정보

- 계정, 원격 분석, 업로드가 없습니다. 문서는 기기에서만 읽습니다
- 원격 이미지는 불러오지 않고 대체 텍스트를 표시합니다
- 링크는 눌렀을 때만 기본 브라우저에서 열립니다

### 키보드

| 키 | 동작 |
|---|---|
| Ctrl+O, Ctrl+Shift+O | 파일 열기, 폴더 열기 |
| Ctrl+F, Enter, Shift+Enter | 문서에서 찾기, 다음 결과, 이전 결과 |
| Ctrl+P | 파일 목록 거르기. 화살표 키로 이동하고 Enter로 본문 검색 |
| Ctrl+K | 노트로 이동 |
| Alt+왼쪽, Alt+오른쪽 | 뒤로, 앞으로 |
| Esc | 창 닫기, 집중 보기 끝내기 |

### 한도

| 항목 | 한도 |
|---|---|
| 문서 | `.md`, `.markdown`, 최대 10 MB, UTF-8·UTF-16·한국어 CP949 |
| 이미지 | 열린 폴더 안의 PNG, JPEG, GIF, WebP, AVIF, BMP, SVG, 각각 최대 8 MB |
| 폴더 | 노트 500개, 깊이 8단계. 숨은 폴더와 `node_modules`, `target`, `dist`는 건너뜀 |
| 폴더 검색 | 노트마다 5곳, 전체 80곳. 노트마다 앞 200,000자까지 찾으며, 큰 폴더에서도 최소 80,000자 |
| 연결된 노트 | 목록마다 40개 |

폴더 한도 때문에 빠진 것이 있으면 화면에 알립니다.

브라우저에서 파일 하나만 열면 주변 파일에 접근할 수 없어 이미지가 대체 텍스트로 표시됩니다. File System Access API를 지원하는 브라우저에서 폴더를 여세요. Windows 앱은 최근 파일과 스크롤 위치를 기억하고 마지막 폴더를 다시 엽니다.

## 앱 업데이트

설치된 Windows 앱은 시작할 때 GitHub Releases에서 새 버전을 확인합니다. **업데이트 확인** 버튼으로 다시 확인할 수 있습니다. 새 버전이 있으면 다운로드하고 업데이트 서명을 검증한 뒤 **업데이트 설치** 버튼을 표시합니다. Windows 설치 프로그램이 업데이트를 마치고 앱을 다시 시작하며, 모든 창에서 보던 문서와 폴더를 다시 엽니다. 마크다운 문서는 기기에 그대로 있으며, 업데이트 확인 시 GitHub에 문서를 업로드하지 않습니다.

버전 0.1.0에는 업데이트 기능이 없습니다. 먼저 GitHub Releases에서 0.1.1 이상을 한 번 설치해야 이후 버전을 앱 안에서 업데이트할 수 있습니다. 업데이트 서명과 Windows 코드 서명은 별개이므로, 코드 서명이 없는 설치 파일에는 여전히 SmartScreen 경고가 표시될 수 있습니다.

## 브라우저 버전

`docs/index.html`을 열거나 [웹 뷰어](https://jiwon.io/markdown-viewer/)를 사용하세요. 한 번 방문한 뒤에는 다이어그램을 빼고 오프라인에서도 동작하며, 브라우저에서 앱으로 설치할 수 있습니다. 로컬 서버를 실행하려면:

```sh
python -m http.server 8000 --directory docs
```

## 직접 빌드

Node.js, Rust MSVC 도구 모음, Microsoft C++ Build Tools, WebView2를 설치한 뒤 실행하세요.

```sh
npm ci
npm run desktop:build
```

NSIS 설치 파일은 `src-tauri/target/release/bundle/nsis/`에 생성됩니다. 이 로컬 빌드는 업데이트 서명을 만들지 않습니다. 의존성을 업데이트했다면 `npm run vendor`로 저장소에 포함된 브라우저 번들을 갱신하세요. Pillow가 있으면 `python scripts/generate-icons.py`로 아이콘을 다시 만들 수 있습니다.

## 업데이트 배포

`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`의 버전을 같게 유지하세요. 업데이트 서명 공개 키는 Tauri 설정에 들어 있습니다. 개인 키는 저장소 밖의 `%USERPROFILE%\.tauri\markdown-viewer.key`와 GitHub의 `release` environment에 있는 `TAURI_SIGNING_PRIVATE_KEY` 시크릿에 있으며, `main`과 `v*` 태그에서만 쓸 수 있습니다. 개인 키를 안전하게 백업하세요. 잃어버리면 기존 설치 앱이 이후 업데이트를 신뢰할 수 없습니다. 저장소에 올리지 마세요.

로컬 서명 빌드는 `./scripts/build-release.ps1`로 만들 수 있습니다. `v<version>` 태그를 푸시하면 Windows 릴리스 워크플로가 설치 파일, `.sig`, `latest.json`, SHA-256 체크섬을 GitHub Releases에 게시합니다. `main`에서 워크플로를 직접 실행하면 게시하지 않고 서명 빌드만 합니다. 앱은 최신 릴리스의 `latest.json`을 읽습니다.

## 개발과 기여

화면 코드는 `docs/`, Tauri 명령과 설치 설정은 `src-tauri/`에 있습니다. `npm run test:model`은 공통 규칙을, `npm run test:smoke`와 `npm run test:features`는 Microsoft Edge에서 화면을 검사합니다. `npm run test:desktop:build`로 만든 뒤 `npm run test:desktop`을 실행하면 실제 앱을 검사하며, 설치된 앱의 기록은 건드리지 않습니다. `docs/index.html`이나 `docs/i18n.js`를 고치면 `npm run pages`로 `docs/ko/`의 한국어 페이지를 다시 만드세요. `src-tauri/windows/installer.nsi`는 Tauri 2.13.1 NSIS 템플릿을 바탕으로 합니다. Tauri CLI를 올릴 때 함께 검토하세요. 재현 가능한 문제와 개선 사항은 Pull Request로 보내주세요. 코드 주석과 기본 문서는 영어로 작성하고 사용자 기능이 바뀌면 한국어 README도 갱신해 주세요.

마크다운 렌더링에는 [markdown-it](https://github.com/markdown-it/markdown-it)과 [DOMPurify](https://github.com/cure53/DOMPurify)를 사용합니다. 코드 강조에는 [highlight.js](https://github.com/highlightjs/highlight.js)를, 본문 글꼴에는 [Noto Serif KR](https://fonts.google.com/noto/specimen/Noto+Serif+KR)를 사용합니다. 라이선스 고지는 `docs/vendor/`와 `docs/fonts/`에 있습니다.

## 라이선스

MIT. [LICENSE](LICENSE)를 참고하세요.
