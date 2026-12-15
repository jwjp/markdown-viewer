# Markdown Viewer

[English](README.md) | **한국어**

Markdown Viewer는 마크다운 파일을 읽기 전용으로 여는 오픈소스 앱입니다. Windows 설치 프로그램과 브라우저 버전을 제공합니다. 기본 언어는 영어이며 화면에서 한국어로 바꿀 수 있습니다. 문서는 기기에서 처리하고 서버로 전송하지 않습니다.

## Windows에 설치

[GitHub Releases](https://github.com/jwjp/markdown-viewer/releases)에서 `-setup.exe` 설치 파일을 받으세요. Windows 10/11과 WebView2가 필요합니다. 설치하면 `.md`, `.markdown` 파일의 **연결 프로그램** 목록에 Markdown Viewer가 추가됩니다. 기존 기본 앱은 유지됩니다. 기본 뷰어로 지정하려면 `.md` 파일을 마우스 오른쪽 버튼으로 클릭한 뒤 **연결 프로그램 → 다른 앱 선택 → Markdown Viewer**를 선택하고 **항상**을 누르세요. 이후 파일을 더블클릭하면 새 뷰어 창에서 열립니다.

현재 설치 파일에는 코드 서명이 없어 Windows SmartScreen 경고가 나타날 수 있습니다. 실행 전에 다운로드 출처를 확인하세요.

## 기능

- 표, 작업 목록, 취소선, GitHub 알림, 코드 블록, 링크, 문서 폴더의 이미지를 포함한 마크다운 읽기
- 자주 쓰는 언어의 코드 강조와 코드 복사
- 읽는 위치를 따라가는 제목 목차, 본문과 원문 검색, 문서 사이 앞/뒤 이동
- YAML 프론트매터, 각주, TeX 수식, 같은 폴더의 다른 파일을 여는 `[[위키 링크]]`로 노트 읽기
- 지금 읽는 노트를 가리키는 노트와, 이 노트가 연결한 노트를 제목으로 보기
- 프론트매터 `aliases` 또는 `alias`에 적은 이름으로 `[[별칭]]`을 열고, 파일 필터와 **이동**에서도 그 이름을 찾기
- 파일 목록에 노트 제목과 접을 수 있는 폴더를 표시하고, `![[image.png]]`로 같은 폴더의 이미지를 본문에 넣기
- 프론트매터의 태그로 파일 목록을 거르기. `ㄱㅅ`처럼 한글 초성으로도 거를 수 있음
- **이동** 버튼이나 Ctrl+K로 열린 폴더의 노트를 제목, 파일 이름, 태그로 바로 열기
- 파일 이름을 거릅니다. 폴더가 열려 있으면 Ctrl+P로 그 필터로 이동하고, 화살표 키로 일치하는 노트를 이동하며, Enter로 폴더 안을 검색합니다. Windows 앱은 스크롤 위치와 마지막 폴더, 마지막 노트를 복원
- 글자 크기와 줄 너비 조절, 인쇄, 밝은/어두운/시스템 테마
- 영어/한국어 전환과 본문용 한국어 명조 글꼴
- 파일 또는 폴더 선택, 끌어 놓기, Windows 탐색기에서 열기. Windows 앱은 최근 파일을 기억합니다
- 계정과 원격 분석 없이 오프라인으로 사용
- Windows 앱에서 새 버전을 확인하고 검증된 업데이트 설치

마크다운의 HTML은 텍스트로 표시합니다. 원격 이미지는 불러오지 않습니다. 열린 문서 폴더 안의 PNG, JPEG, GIF, WebP 이미지는 Windows 앱에서 표시됩니다. 폴더를 열면 같은 폴더의 상대 링크와 이미지도 열 수 있습니다. 파일 목록은 이름으로 거를 수 있습니다. 폴더가 열려 있으면 Ctrl+P로 그 필터로 이동하고, 화살표 키로 일치하는 노트를 이동하며, Enter를 누르면 그 폴더의 마크다운 내용을 검색합니다. 파일 필터와 노트 이동은 한글 초성도 맞춰 주므로 `ㄱㅅ`로 `검색` 같은 제목을 찾을 수 있습니다. **이동** 버튼이나 Ctrl+K는 열린 폴더의 노트를 제목, 파일 이름, 태그, 프론트매터 별칭으로 엽니다. 폴더가 없으면 최근 파일을 보여 줍니다. 노트 링크 위에 포인터를 올리면 그 노트의 제목과 앞부분을 보여 주고, 링크의 제목 위치도 따릅니다. `[[노트]]` 링크는 같은 폴더에서 해당 파일을 엽니다. 위키 링크나 마크다운 링크의 제목은 그 위치로 스크롤합니다. 사이드바에는 지금 노트를 가리키는 다른 노트와, 이 노트가 연결한 노트가 파일 목록과 같은 제목으로 나옵니다. 프론트매터의 `aliases`나 `alias`에 적은 이름은 `[[그 이름]]`으로 그 노트를 엽니다. 파일 필터와 이동 창도 그 이름을 찾습니다. 파일 목록은 폴더로 묶고, 각 폴더는 접을 수 있습니다. 파일 목록은 `title`이나 첫 제목을 보여 주고, 파일 이름은 그 아래에 남습니다. 프론트매터의 `tags`나 `tag`로 파일 목록을 거를 수 있습니다. 열린 노트는 본문 아래에 그 태그를 보여 주고, 태그를 고르면 폴더가 걸러집니다. `![[image.png]]`는 노트 폴더의 PNG, JPEG, GIF, WebP 이미지를 본문에 표시합니다. Windows 앱은 마지막 폴더를 다시 열고, 그 폴더에서 마지막으로 읽던 노트로 돌아갑니다. 문서 앞의 YAML 블록은 미리보기에서 숨기고, 본문에 제목이 없으면 `title`을 제목으로 보여 줍니다. `$...$`, `$$...$$`, `\(...\)`, `\[...\]`로 쓴 TeX 수식은 미리보기에서 렌더합니다. 미리보기 검색은 렌더된 수식 안을 건너뛰고, 원문에는 수식 그대로 남습니다. `[^id]` 각주는 미리보기 끝에 모아서 표시합니다. Windows 앱은 같은 파일을 다시 열면 마지막 스크롤 위치로 돌아갑니다. File System Access API를 지원하는 브라우저에서도 폴더를 열면 같습니다. 브라우저에서 파일 하나만 고르면 주변 파일에 접근할 수 없어 이미지는 대체 텍스트로 표시됩니다. 문서는 UTF-8, UTF-16, 한국어 CP949를 읽을 수 있고 최대 10 MB입니다. 로컬 이미지는 각각 최대 8 MB입니다. 폴더 보기에서는 숨은 디렉터리와 `node_modules`, `target`, `dist`를 건너뛰고 마크다운 파일은 최대 500개까지 보여 줍니다.

## 앱 업데이트

설치된 Windows 앱은 시작할 때 GitHub Releases에서 새 버전을 확인합니다. **업데이트 확인** 버튼으로 다시 확인할 수 있습니다. 새 버전이 있으면 다운로드하고 업데이트 서명을 검증한 뒤 **업데이트 설치** 버튼을 표시합니다. Windows 설치 프로그램이 업데이트를 마치고 앱을 다시 시작합니다. 마크다운 문서는 기기에 그대로 있으며, 업데이트 확인 시 GitHub에 문서를 업로드하지 않습니다.

버전 0.1.0에는 업데이트 기능이 없습니다. 먼저 GitHub Releases에서 0.1.1 이상을 한 번 설치해야 이후 버전을 앱 안에서 업데이트할 수 있습니다. 업데이트 서명과 Windows 코드 서명은 별개이므로, 코드 서명이 없는 설치 파일에는 여전히 SmartScreen 경고가 표시될 수 있습니다.

## 브라우저 버전

`docs/index.html`을 열거나 [웹 뷰어](https://jwjp.github.io/markdown-viewer/)를 사용하세요. 로컬 서버를 실행하려면:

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

`package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`의 버전을 같게 유지하세요. 업데이트 서명 공개 키는 Tauri 설정에 들어 있습니다. 개인 키는 저장소 밖의 `%USERPROFILE%\.tauri\markdown-viewer.key`와 GitHub Actions의 `TAURI_SIGNING_PRIVATE_KEY` 시크릿에 있습니다. 개인 키를 안전하게 백업하세요. 잃어버리면 기존 설치 앱이 이후 업데이트를 신뢰할 수 없습니다. 저장소에 올리지 마세요.

로컬 서명 빌드는 `./scripts/build-release.ps1`로 만들 수 있습니다. `v<version>` 태그를 푸시하면 Windows 릴리스 워크플로가 설치 파일, `.sig`, `latest.json`, SHA-256 체크섬을 GitHub Releases에 게시합니다. 앱은 최신 릴리스의 `latest.json`을 읽습니다.

## 개발과 기여

화면 코드는 `docs/`, Tauri 명령과 설치 설정은 `src-tauri/`에 있습니다. `src-tauri/windows/installer.nsi`는 Tauri 2.11.5 NSIS 템플릿을 바탕으로 합니다. Tauri CLI를 올릴 때 함께 검토하세요. 재현 가능한 문제와 개선 사항은 Pull Request로 보내주세요. 코드 주석과 기본 문서는 영어로 작성하고 사용자 기능이 바뀌면 한국어 README도 갱신해 주세요.

마크다운 렌더링에는 [markdown-it](https://github.com/markdown-it/markdown-it)과 [DOMPurify](https://github.com/cure53/DOMPurify)를 사용합니다. 코드 강조에는 [highlight.js](https://github.com/highlightjs/highlight.js)를, 본문 글꼴에는 [Noto Serif KR](https://fonts.google.com/noto/specimen/Noto+Serif+KR)를 사용합니다. 라이선스 고지는 `docs/vendor/`와 `docs/fonts/`에 있습니다.

## 라이선스

MIT. [LICENSE](LICENSE)를 참고하세요.
