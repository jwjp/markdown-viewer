// The note behind "See an example" on the web version, in each language of the interface.
(function (root) {
  'use strict';

  root.EXAMPLE_NOTES = {
    en: {
      name: 'Example.md',
      text: String.raw`---
title: A tour of the viewer
tags: [example]
---

This note shows what the viewer can display. Switch to **Source** above to see how it is written.

> [!TIP]
> Press Ctrl+F to search, or drop your own .md file anywhere on this page.

## Lists and tables

- [x] Open a note
- [ ] Open a folder of notes

| Format | Written as |
|---|---|
| Bold | ${'`**bold**`'} |
| Highlight | ${'`==highlight==`'} |

## Code

${'```'}js
const notes = files.filter((file) => file.name.endsWith('.md'));
console.log(${'`${notes.length} notes`'});
${'```'}

## Math

The roots of $ax^2 + bx + c = 0$ are

$$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$$

## Diagrams

Turn on **Diagrams** above to draw this one.

${'```'}mermaid
flowchart LR
  A[Your file] --> B[Your browser] --> C[This page]
${'```'}

Nothing you open leaves your device.[^1]

[^1]: The page reads the file itself. There is no server to send it to.
`
    },
    ko: {
      name: '예시.md',
      text: String.raw`---
title: 뷰어 둘러보기
tags: [예시]
---

이 뷰어로 볼 수 있는 것을 모은 노트입니다. 위의 **원문**을 누르면 어떻게 썼는지 볼 수 있습니다.

> [!TIP]
> Ctrl+F로 찾을 수 있습니다. 가지고 있는 .md 파일을 이 화면에 끌어다 놓아도 열립니다.

## 목록과 표

- [x] 노트 열기
- [ ] 노트 폴더 열기

| 서식 | 쓰는 법 |
|---|---|
| 굵게 | ${'`**굵게**`'} |
| 강조 | ${'`==강조==`'} |

## 코드

${'```'}js
const notes = files.filter((file) => file.name.endsWith('.md'));
console.log(${'`노트 ${notes.length}개`'});
${'```'}

## 수식

$ax^2 + bx + c = 0$의 근은 다음과 같습니다.

$$x = \frac{-b \pm \sqrt{b^2 - 4ac}}{2a}$$

## 다이어그램

위의 **다이어그램**을 켜면 아래 그림이 나타납니다.

${'```'}mermaid
flowchart LR
  A[내 파일] --> B[내 브라우저] --> C[이 화면]
${'```'}

여는 문서는 기기 밖으로 나가지 않습니다.[^1]

[^1]: 화면이 파일을 직접 읽습니다. 파일을 보낼 서버가 없습니다.
`
    }
  };
})(globalThis);
