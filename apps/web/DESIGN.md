---
name: "Claim Trail — Evidence Desk"
description: "An archival evidence desk where every claim keeps a visible route back to its source"
colors:
  carbon: "#1b1d1a"
  carbon-deep: "#11120f"
  paper: "#f5f0e3"
  paper-strong: "#fffaf0"
  muted-ink: "#625e55"
  paper-line: "#c9c0ad"
  ledger-rule: "#aaa18e"
  chartreuse: "#e7e34f"
  chartreuse-deep: "#c7c536"
  chartreuse-hover: "#f4f178"
  cobalt: "#2f63ac"
  cobalt-soft: "#dce7f4"
  oxblood: "#9e3d3e"
  oxblood-soft: "#f1ded8"
  evidence-support: "#347452"
  evidence-warning: "#80641d"
  evidence-warning-soft: "#f4edce"
  evidence-mixed: "#69548d"
  focus: "#265fae"
typography:
  display:
    fontFamily: "Source Serif 4 Variable, Source Serif 4, Georgia, serif"
    fontSize: "clamp(52px, 4.7vw, 68px)"
    fontWeight: 690
    lineHeight: 0.98
    letterSpacing: "-0.024em"
  headline:
    fontFamily: "Source Serif 4 Variable, Source Serif 4, Georgia, serif"
    fontSize: "clamp(36px, 3.6vw, 52px)"
    fontWeight: 650
    lineHeight: 1.04
    letterSpacing: "-0.025em"
  title:
    fontFamily: "Source Serif 4 Variable, Source Serif 4, Georgia, serif"
    fontSize: "26px"
    fontWeight: 590
    lineHeight: 1.04
    letterSpacing: "-0.025em"
  body:
    fontFamily: "IBM Plex Sans Variable, IBM Plex Sans, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "normal"
  label:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "8px"
    fontWeight: 650
    lineHeight: 1
    letterSpacing: "0.07em"
rounded:
  hairline: "1px"
  control: "2px"
  action: "3px"
  field: "10px"
  full: "999px"
spacing:
  micro: "8px"
  control: "12px"
  row: "16px"
  cluster: "20px"
  section: "38px"
  feature: "54px"
components:
  button-primary:
    backgroundColor: "{colors.chartreuse}"
    textColor: "{colors.carbon}"
    rounded: "{rounded.action}"
    padding: "12px 19px"
    height: "50px"
  button-primary-hover:
    backgroundColor: "{colors.chartreuse-hover}"
    textColor: "{colors.carbon}"
    rounded: "{rounded.action}"
    padding: "12px 19px"
    height: "50px"
  nav-active:
    backgroundColor: "transparent"
    textColor: "{colors.carbon}"
    rounded: "{rounded.control}"
    padding: "8px 11px"
    height: "42px"
  language-active:
    backgroundColor: "{colors.carbon}"
    textColor: "{colors.paper-strong}"
    rounded: "{rounded.hairline}"
    padding: "5px 7px"
    height: "30px"
  input:
    backgroundColor: "#ffffff"
    textColor: "{colors.carbon}"
    rounded: "{rounded.field}"
    padding: "17px"
---

# Design System: Claim Trail — Evidence Desk

## Overview

**Creative North Star: "The Archival Evidence Desk"**

Claim Trail выглядит как физический исследовательский стол, на котором утверждение становится делом с адресом: источник, сохранённая версия страницы, точная цитата, связь и проверка остаются в одном непрерывном следе. Тёплая бумага, сдержанная новостная типографика Source Serif 4, тонкие линейки и фолио-метаданные создают архивный характер; IBM Plex Sans удерживает интерфейс точным и рабочим.

Это не карточный SaaS-dashboard и не декоративная «газета». Композиция остаётся открытой, плоской и доказательной: крупный тезис соседствует с линованным ledger, а цвет появляется только там, где он кодирует маршрут, вердикт или главное действие.

**Key Characteristics:**

- тёплое бумажное поле с едва заметной волокнистой текстурой;
- carbon-типографика и тонкие линейки вместо каскада карточек;
- cobalt для адресов, точных фрагментов, индексов и активного следа;
- oxblood для refutation и других отрицательных доказательных состояний;
- редкий chartreuse для главного CTA, логомарка и текущего маршрута;
- Source Serif 4 для утверждений, цитат и editorial hierarchy, IBM Plex Sans для управления;
- системный mono только для хешей, координат, версий, индексов и коротких статусов.

## Colors

Палитра имитирует рабочий архив: состаренная бумага и угольные чернила составляют почти весь экран, cobalt ведёт пользователя по доказательному маршруту, oxblood ставит смысловой штамп, а chartreuse остаётся редким действием.

### Primary

- **Archival Cobalt:** адресация, нумерация маршрута, underline точной цитаты, активный ledger-tab и подтверждённый exact-match gate.
- **Rare Chartreuse:** главное действие, сигнатурные полосы знака и тонкий индикатор активного маршрута.

### Secondary

- **Oxblood Stamp:** опровержение и отрицательное отношение; используется вместе с текстовой меткой, а не как самостоятельный сигнал.
- **Evidence Support / Warning / Mixed:** семантические состояния на рабочих поверхностях графа, таблицы и предупреждений. Они не становятся декоративной палитрой публичной страницы.

### Neutral

- **Evidence Paper / Fresh Sheet:** общий холст и слегка более светлые листы, строки и панели чтения.
- **Carbon / Deep Carbon:** основной текст и редкие тёмные технические артефакты.
- **Muted Ink / Paper Line / Ledger Rule:** вторичный текст, сетка, dashed-разделители и рамки архивных записей.

**The Rare Action Rule.** Chartreuse принадлежит одному главному действию в локальной области; его редкость сохраняет приоритет.

**The Provenance Color Rule.** Cobalt означает маршрут и проверяемую адресацию, oxblood — опровержение; семантические цвета всегда сопровождаются текстом.

## Typography

**Display Font:** Source Serif 4 Variable / Source Serif 4 с Georgia fallback.
**Body Font:** IBM Plex Sans Variable / IBM Plex Sans с Arial fallback.
**Label/Mono Font:** ui-monospace, SFMono-Regular, Menlo, monospace.

**Character:** Source Serif 4 даёт утверждениям и точным цитатам плотный новостной авторитет, близкий к BBC Reith Serif по рабочему ощущению, но остаётся открытым шрифтом с полной кириллицей. IBM Plex Sans делает управление, пояснения и длинное чтение нейтральными; mono маркирует только машинно-проверяемые координаты записи.

### Hierarchy

- **Display** (690, `clamp(52px, 4.7vw, 68px)`, 0.98): короткий тезис первого экрана, обычно не шире 10–11 знаков в строке.
- **English display adaptation:** английский тезис использует весь доступный claim-column и немного меньший responsive scale (`clamp(50px, 4.45vw, 64px)`), чтобы сохранять 4 строки на desktop и 3 на mobile вместо искусственно узкой пятистрочной колонки.
- **Headline** (650, `clamp(36px, 3.6vw, 52px)`, 1.04): редакционные переходы между разделами без журнального oversizing.
- **Title** (590, 26px, 1.04): claim, источник, статья и заголовок доказательного блока.
- **Body** (400, 15px, 1.65): объяснение метода и ориентирующий текст; держать строки примерно в пределах 46–70ch по контексту.
- **Label** (650, 8px, 0.07em, uppercase): номер шага, версия, тип источника, hash и состояние gate.

**The Three Registers Rule.** Source Serif 4 сообщает утверждение и цитату, IBM Plex Sans объясняет и управляет, mono адресует запись; не смешивать эти роли внутри одного текстового уровня.

## Layout

Широкая публичная сцена ограничена 1500px и начинается с slim masthead. Hero — асимметричный разворот: слева узкая claim-column, справа открытый ledger; вертикальный desk-index и боковой folio-tab работают как архивные поля, а не как самостоятельные карточки. Внутри ledger одна cobalt-линия связывает четыре последовательные записи. Следующие секции продолжают ту же логику через ruled rows, двуколоночные сравнения и линейные case-study записи.

Поля первого экрана составляют 44px сверху, 42px справа, 34px снизу и 66px слева; внутренний ритм строится вокруг 8–20px, крупные разделы разделены 104–168px. Границы толщиной 1px и dashed rules важнее фоновых контейнеров. Главный маршрут приложения остаётся route-first: desktop использует горизонтальную навигацию, mobile — фиксированную нижнюю.

До 1100px claim-column и ledger складываются вертикально. До 720px masthead сокращается до бренда и языка, desk-index, folio-tab, hero facts и рукописная аннотация скрываются, четыре ledger-tab становятся сеткой 2×2, а строки evidence route — одной колонкой. Горизонтальные поля становятся 16px; comparison, benchmark и cases переходят в один поток, а нижняя навигация сохраняет touch target не меньше 48px.

**The Open Ledger Rule.** Сначала строить композицию линиями, полями и последовательными строками; отдельная карточка появляется только когда объект действительно должен ощущаться вынутым из общего реестра.

## Elevation & Depth

Система плоская по умолчанию. Бумажная текстура, смена тона, border и физические перекрытия создают глубину без стандартных dashboard shadows. Исключение — выступающий folio-tab (`8px 14px 24px rgba(68,54,31,.1)`) и редкие интерактивные/графические объекты, которым нужна физическая отделённость; тёмный reproducibility artifact использует тональный контраст, а не подъём.

**The Desk Surface Rule.** Если глубину можно передать бумагой, линейкой или перекрытием, тень не используется.

## Shapes

Основной язык прямой и почти квадратный: nav и language controls имеют 1–2px, действия и технические поверхности — 3px. Круг разрешён для нумерованных route-index и коротких status markers; асимметричный folio-tab (8px 8px 18px 8px) имитирует выступающий архивный ярлык. У существующих длинных form fields сохраняется более мягкий радиус 8–10px для удобства ввода, но новые Evidence Desk controls не наследуют его автоматически.

**The Square Instrument Rule.** Обычный интерактивный control остаётся квадратным или почти квадратным; pill и крупный мягкий radius не используются как нейтральный стиль.

## Components

### Buttons

- **Shape:** компактный прямоугольник с почти квадратным углом (3px); hero CTA имеет высоту 50px и padding 12px 19px.
- **Primary:** chartreuse sheet с carbon-текстом и тонкой тёмно-жёлтой границей.
- **Hover / Focus:** на точном pointer hover фон светлеет, control поднимается на 1px за 150–160ms; `:active` сжимается до 0.97. Keyboard focus — cobalt outline 3px с offset 3px.
- **Text action:** бесфоновой текст с заметным underline-offset (6px); используется рядом с одним primary, а не конкурирует с ним.

### Chips

- **Style:** короткие evidence statuses могут оставаться mono-капсулами на рабочих маршрутах, потому что обозначают состояние, а не действие.
- **State:** semantic fill и label идут вместе; выбранность не должна подменять relation color.

### Cards / Containers

- **Corner Style:** ledger, benchmark и case rows открыты и прямоугольны; тёмный artifact использует 3px. Отдельный folio имеет собственный асимметричный силуэт.
- **Background:** прозрачная или полупрозрачная paper-плоскость; cobalt-soft допустим для сравниваемой доказательной колонки.
- **Shadow Strategy:** без теней по умолчанию; исключения перечислены в Elevation & Depth.
- **Border:** 1px solid или dashed ledger rules разделяют записи и метаданные.
- **Internal Padding:** 16–30px у строк, 38–54px у крупных смысловых блоков.

### Inputs / Fields

- **Style:** существующие длинные поля используют белый лист, paper-line border, 17px padding и радиус 10px; короткие новые controls следуют квадратному языку 1–3px.
- **Focus:** cobalt border/outline и слабая подсветка; видимый focus никогда не удаляется без эквивалентной замены.
- **Error / Disabled:** warning-тон сопровождается явным текстом; disabled снижает opacity и не двигается.

### Navigation

Desktop masthead использует три маршрута с иконками: проект, новый анализ и сохранённые. Проект на `/` служит единственной публичной точкой входа и объединяет связанные evaluation/paper surfaces в одном active state; отдельной обзорной страницы нет, а методология остаётся доступна через контекстные ссылки внутри исследовательских страниц. Активный адрес отмечается 2px chartreuse-line, а не тяжёлой плашкой. Переключатель языка — квадратная рамка, выбранный язык меняется на carbon fill. На mobile те же три маршрута закреплены снизу, active state получает нижнюю chartreuse-line, а верх остаётся за брендом и языком.

### Evidence Route

Evidence route — сигнатурный компонент: четыре ruled row от primary source к exact quotation, claim и relation соединены одной cobalt-линией. Круглые индексы сидят непосредственно на линии, exact fragments подчёркнуты cobalt, а refutation завершается слегка повёрнутым oxblood stamp. Порядок и точный текст важнее декоративного эффекта; если evidence отсутствует, маршрут не рисует ложную связь.

### Folio Metadata

Версия, hash, номер страницы, source role и стадия оформляются как короткие mono-координаты. Desktop может использовать боковой folio-tab и вертикальный desk-index; mobile скрывает их, если они дублируют информацию и мешают основной цепочке.

### Motion

Базовые hover/press переходы занимают 140–160ms и используют `cubic-bezier(.23,1,.32,1)` для физически быстрого отклика. Единственный повествовательный reveal — cobalt trace, который рисуется сверху вниз за 880ms после задержки 150ms. При `prefers-reduced-motion` линия сразу отображается в конечном состоянии, все остальные animations и transitions сокращаются до практически нулевой длительности.

**The One Trace Rule.** На одном экране допускается один непрерывный повествовательный reveal; повторяющиеся entrance-анимации не конкурируют с чтением доказательств.

### Product States

- **Readiness ledger:** четыре ruled row для офлайн-демо, истории, поиска и модели. `READY` означает локальную конфигурацию, а не доказанный внешний provider-health; ключи и значения окружения никогда не показываются.
- **Field error:** oxblood left rule, `aria-invalid`, короткая заметка непосредственно под полем и возврат keyboard focus. Ошибка не заменяется общей плашкой и не очищает введённый текст.
- **Run error:** открытый oxblood ledger с кодом, точным этапом, retryability и следующим действием. Configuration, search, fetch, classification, exact-evidence и persistence не смешиваются.
- **Warning / partial:** amber ledger остаётся отдельным от hard error; валидные доказательства успешных источников сохраняются рядом с ограничениями других источников.
- **Running:** интерфейс показывает протокол ожидаемых этапов, но не рисует проценты и не помечает этапы завершёнными до единственного ответа синхронного endpoint.
- **Saved run:** выбранный атомарный тезис помечается `selected/выбран`, а финальный статус (`completed/partial/failed`) показывается отдельным штампом. Selection никогда не читается как активное выполнение.

**The Truthful State Rule.** Визуальная интенсивность следует реальному состоянию данных; интерфейс не симулирует прогресс, readiness, успешное сохранение или наличие доказательства.

## Do's and Don'ts

### Do:

- **Do** сохранять ощущение открытого архивного стола: paper texture, carbon ink, ruled rows и фолио-метаданные.
- **Do** показывать полный маршрут от источника и версии страницы к точной цитате, claim и relation.
- **Do** использовать cobalt для адресации и exact-fragment marks, oxblood для refutation и chartreuse для одного главного действия.
- **Do** держать основные controls квадратными, а круги и асимметричные формы резервировать для route-index и folio.
- **Do** сохранять полный текст, видимый focus, текстовые labels для цвета и табличную альтернативу графу.
- **Do** проверять desktop и mobile как самостоятельные композиции, а не как масштабирование одной сетки.

### Don't:

- **Don't** возвращать карточный SaaS-dashboard, тёмную control-room оболочку или moss как доминирующую палитру.
- **Don't** использовать chartreuse на нескольких конкурирующих действиях или как большой декоративный фон.
- **Don't** заменять cobalt route и oxblood verdict произвольными brand-акцентами.
- **Don't** добавлять pill controls, большие равномерные радиусы, стеклянные панели или каскад мягких теней.
- **Don't** применять Source Serif 4 к controls или mono к длинным объяснениям и цитатам.
- **Don't** полагаться на hover, цвет или trace animation как на единственный носитель состояния.
- **Don't** превращать article summary, fixture benchmark или model confidence в доказательство истины.
