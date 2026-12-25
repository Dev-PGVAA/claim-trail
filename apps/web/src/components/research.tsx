"use client";

import Link from "next/link";
import type { evaluateBenchmark } from "@claim/evaluation";
import { useLanguage } from "./i18n";
import { demoRu } from "./demo-copy";

type Report = ReturnType<typeof evaluateBenchmark>;
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

function MetricCell({ label, value }: { label: string; value: number }) {
  return <div className="metric-cell"><span>{label}</span><strong>{percent(value)}</strong><div aria-hidden="true"><i style={{ width: percent(value) }}/></div></div>;
}

export function EvaluationDashboard({ report }: { report: Report }) {
  const { label, language, message } = useLanguage(); const ru = language === "ru";
  return <div className="research-page evaluation-page">
    <header className="research-heading"><h1>{ru ? "Метрики, которые можно пересчитать." : "Metrics you can recalculate."}</h1><p>{ru ? `Точность, полнота и F1 считаются одним и тем же кодом в панели оценки, тестах и отчёте. ${report.caseCount} офлайн-фикстур проверяют контракт системы, а не заявляют качество на всём интернете.` : `Precision, recall, and F1 come from the same code used by the dashboard, tests, and report. The ${report.caseCount} offline fixtures test the system contract; they do not estimate performance across the web.`}</p></header>
    <section className="benchmark-scope"><strong>{report.caseCount}</strong><p>{ru ? "версионированных сценариев" : "versioned scenarios"}</p><span>{message(report.scope)}</span></section>
    <div className="method-comparison">
      <MetricPanel title="Claim Trail" subtitle={ru ? "Точная цитата + проверка происхождения" : "Exact quote + provenance validation"} metrics={report.claimTrail} ru={ru}/>
      <MetricPanel title="LLM-only-style" subtitle={ru ? "Детерминированная непроверяемая базовая модель" : "Deterministic unvalidated baseline"} metrics={report.llmOnly} ru={ru}/>
    </div>
    <section className="evaluation-table"><div className="section-heading"><div><h2>{ru ? "Абляции происхождения" : "Provenance ablations"}</h2><p>{ru ? "Один корпус сравнивает обычный RAG, полный граф, вариант без поиска первоисточника и вариант без дедупликации." : "The same corpus compares regular RAG, the full graph, no primary-source discovery, and no deduplication."}</p></div></div><div className="table-scroll"><table><thead><tr><th>{ru ? "Вариант" : "Variant"}</th><th>{ru ? "Корректность цитат" : "Citation correctness"}</th><th>{ru ? "Покрытие" : "Evidence coverage"}</th><th>{ru ? "Независимость" : "Source independence"}</th><th>{ru ? "Контрдоказательства" : "Counterevidence"}</th></tr></thead><tbody>{([
      [ru ? "Обычный RAG" : "Regular RAG", report.variants.regularRag],
      [ru ? "Граф происхождения" : "Provenance graph", report.variants.provenanceGraph],
      [ru ? "Без поиска первоисточника" : "No primary-source discovery", report.variants.withoutPrimarySourceSearch],
      [ru ? "Без дедупликации" : "No deduplication", report.variants.withoutDeduplication],
    ] as const).map(([name, metrics]) => <tr key={name}><td>{name}</td><td>{percent(metrics.citationCorrectness)}</td><td>{percent(metrics.evidenceCoverage)}</td><td>{percent(metrics.sourceIndependence)}</td><td>{percent(metrics.counterevidenceDiscovery)}</td></tr>)}</tbody></table></div></section>
    <section className="evaluation-table"><div className="section-heading"><div><h2>{ru ? "Результаты по сценариям" : "Case-level results"}</h2><p>{ru ? "Эталонные метки, предсказания Claim Trail и базовой модели хранятся в репозитории." : "Gold labels, Claim Trail predictions, and baseline outputs are version controlled."}</p></div></div><div className="table-scroll"><table><thead><tr><th>{ru ? "Сценарий" : "Case"}</th><th>{ru ? "Эталон" : "Gold"}</th><th>Claim Trail</th><th>LLM-only</th><th>{ru ? "Цитата" : "Quote"}</th></tr></thead><tbody>{report.cases.map((item) => <tr key={item.id}><td><Link href={`/analyses/demo:${item.id}`}>{ru ? demoRu[item.id]?.title ?? item.title : item.title}</Link></td><td>{item.gold.relations.map(label).join(" + ")}</td><td>{item.claimTrail.relations.map(label).join(" + ")}</td><td>{item.llmOnly.relations.map(label).join(" + ")}</td><td>{item.claimTrail.fragments.length ? (ru ? "точная" : "exact") : (ru ? "нет" : "none")} / {item.llmOnly.fragments.length ? (ru ? "непроверенная" : "unvalidated") : (ru ? "нет" : "none")}</td></tr>)}</tbody></table></div></section>
    <section className="evaluation-table"><div className="section-heading"><div><h2>{ru ? "Тест реализуемости: 5 кейсов AVeriTeC" : "Feasibility sprint: 5 AVeriTeC cases"}</h2><p>{ru ? "Кейсы и эталонные метки зафиксированы, но реальный прогон ещё не выдаётся за выполненный." : "Cases and gold labels are fixed, but the live run is not represented as completed."}</p></div><span>{label(report.averitecSprint.status)}</span></div><div className="table-scroll"><table><thead><tr><th>{ru ? "Утверждение" : "Claim"}</th><th>{ru ? "Эталон" : "Gold"}</th><th>{ru ? "Источник" : "Evidence"}</th></tr></thead><tbody>{report.averitecSprint.cases.map((item) => <tr key={item.id}><td>{item.claim}</td><td>{label(item.expectedLabel)}</td><td><a href={item.evidenceUrl} target="_blank" rel="noreferrer">{ru ? "Открыть" : "Open"} ↗</a></td></tr>)}</tbody></table></div><small>{report.averitecSprint.attribution}</small></section>
    <section className="evaluation-table"><div className="section-heading"><div><h2>{ru ? "Отрицательные результаты" : "Negative results"}</h2><p>{ru ? "Сбои и случаи, где граф не помогает, публикуются рядом с метриками." : "Failures and cases where the graph does not help are published alongside the metrics."}</p></div></div><div className="table-scroll"><table><thead><tr><th>{ru ? "Категория" : "Category"}</th><th>{ru ? "Статус" : "Status"}</th><th>{ru ? "Кейсы" : "Cases"}</th><th>{ru ? "Граница" : "Boundary"}</th></tr></thead><tbody>{report.negativeResults.map((item) => <tr key={item.category}><td>{label(item.category)}</td><td>{label(item.status)}</td><td>{item.caseIds.join(", ") || "—"}</td><td>{message(item.note)}</td></tr>)}</tbody></table></div></section>
    <section className="research-boundary"><h2>{ru ? "Скорость: честное сравнение до/после" : "Latency: an honest before/after comparison"}</h2>{report.latency.status === "measured" ? <p>{ru ? `Медиана ранней половины: ${report.latency.baselineMedianMs} мс; поздней: ${report.latency.currentMedianMs} мс; изменение: ${report.latency.changePercent!.toFixed(1)}%.` : `Earlier-half median: ${report.latency.baselineMedianMs} ms; later-half median: ${report.latency.currentMedianMs} ms; change: ${report.latency.changePercent!.toFixed(1)}%.`}</p> : <p>{ru ? `Пока недостаточно сопоставимых данных реальных запусков: ${report.latency.samples.length}/${report.latency.minimumSamples}. Интерфейс не подставляет вымышленные цифры.` : `Not enough comparable live data yet: ${report.latency.samples.length}/${report.latency.minimumSamples} runs. The interface does not substitute invented numbers.`}</p>}<p>{report.latency.providerSignature ? `${ru ? "Конфигурация" : "Configuration"}: ${report.latency.providerSignature}. ` : ""}{ru ? "Сравниваются только запуски одной пары поиска и модели; каждый запуск сохраняет общую длительность и время шагов." : "Only runs with the same search/model pair are compared; every run stores total and per-step duration."}</p></section>
    <section className="research-boundary"><h2>{ru ? "Как читать цифры" : "How to read the numbers"}</h2><p>{ru ? `100% Claim Trail здесь означает, что реализация соблюдает собственные ${report.caseCount} сохранённых контрактов. Это проверочный тест, а не доказательство обобщения. В технической записке зафиксированы версия данных, формулы, базовая модель и ограничения.` : `Claim Trail’s 100% here means the implementation satisfies its ${report.caseCount} stored contracts. This is a smoke benchmark, not proof of generalization. The paper freezes the dataset version, formulas, baseline, and limitations.`}</p><Link href="/paper">{ru ? "Открыть техническую записку" : "Open the technical paper"} →</Link></section>
  </div>;
}

function MetricPanel({ title, subtitle, metrics, ru }: { title: string; subtitle: string; metrics: Report["claimTrail"]; ru: boolean }) {
  return <section className="metric-panel"><header><h2>{title}</h2><p>{subtitle}</p></header><h3>{ru ? "Классификация" : "Classification"}</h3><div className="metric-grid"><MetricCell label={ru ? "Точность" : "Precision"} value={metrics.classification.precision}/><MetricCell label={ru ? "Полнота" : "Recall"} value={metrics.classification.recall}/><MetricCell label="F1" value={metrics.classification.f1}/></div><h3>{ru ? "Извлечение доказательств" : "Evidence extraction"}</h3><div className="metric-grid"><MetricCell label={ru ? "Точность" : "Precision"} value={metrics.extraction.precision}/><MetricCell label={ru ? "Полнота" : "Recall"} value={metrics.extraction.recall}/><MetricCell label="F1" value={metrics.extraction.f1}/></div></section>;
}

export function PublicProjectPage({ report }: { report: Report }) {
  const { language } = useLanguage(); const ru = language === "ru";
  const cases = [
    { id: "mariner-4", index: "01", verdict: ru ? "ИСТИННОЕ" : "TRUE", title: ru ? "Mariner 4 вернул первые снимки Марса крупным планом" : "Mariner 4 returned the first close-up images of Mars", detail: ru ? "Первоисточник NASA и точная подтверждающая цитата." : "A NASA primary source and an exact supporting quotation." },
    { id: "sun-planet", index: "02", verdict: ru ? "ЛОЖНОЕ" : "FALSE", title: ru ? "Солнце — планета Солнечной системы" : "The Sun is a planet in the Solar System", detail: ru ? "Первоисточник NASA прямо определяет Солнце как звезду." : "A NASA primary source explicitly identifies the Sun as a star." },
    { id: "pluto-planets", index: "03", verdict: ru ? "СПОРНОЕ" : "DISPUTED", title: ru ? "Плутон — девятая планета" : "Pluto is the ninth planet", detail: ru ? "Историческое утверждение и современная классификация сосуществуют в одном источнике." : "The historical claim and modern classification coexist in one source." },
  ];
  return <div className="research-page project-page">
    <section className="landing-hero evidence-desk-hero">
      <aside className="desk-index" aria-hidden="true"><span>CT-01</span><b>EVIDENCE DESK</b><i/></aside>
      <div className="landing-hero-copy">
        <h1 className={`hero-thesis ${ru ? "is-ru" : "is-en"}`}>{ru ? "Факт без адреса — только мнение." : "A fact without an address is only an opinion."}</h1>
        <div className="desk-record"><span>{ru ? "ЛЕДЖЕР ДОКАЗАТЕЛЬСТВ" : "EVIDENCE LEDGER"}</span><b>v1.0</b></div>
        <p>{ru ? "Claim Trail не просит модель вынести вердикт. Он сохраняет маршрут от утверждения к версии страницы, точной цитате и проверяемой связи." : "Claim Trail does not ask a model for a verdict. It preserves the route from a claim to a page version, exact quotation, and inspectable relation."}</p>
        <div className="hero-actions"><Link href="/analyze" className="primary-action">{ru ? "Проверить утверждение" : "Trace a claim"} →</Link><Link href="/graphs/demo:sun-planet" className="text-action">{ru ? "Открыть живой граф" : "Open the live graph"}</Link></div>
        <dl className="landing-facts"><div><dt>{ru ? "Версия" : "Version"}</dt><dd>{report.benchmarkVersion}</dd></div><div><dt>{ru ? "Тестовый корпус" : "Test corpus"}</dt><dd>{report.caseCount} {ru ? "сценариев" : "scenarios"}</dd></div><div><dt>{ru ? "Целостность" : "Integrity"}</dt><dd>SHA-256</dd></div></dl>
      </div>
      <EvidenceTheatre ru={ru}/>
    </section>

    <ol className="landing-process" aria-label={ru ? "Этапы анализа" : "Analysis stages"}>{[
      [ru ? "Декомпозиция" : "Decompose", ru ? "Один проверяемый тезис" : "One testable claim"],
      [ru ? "Снимок" : "Snapshot", ru ? "Текст, URL и хеш" : "Text, URL, and hash"],
      [ru ? "Валидация" : "Validate", ru ? "Точное совпадение цитаты" : "Exact quotation match"],
      [ru ? "Граф" : "Graph", ru ? "Связи и зависимости" : "Relations and dependencies"],
    ].map(([title, detail], index) => <li key={title}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{title}</strong><small>{detail}</small></div></li>)}</ol>

    <section className="landing-comparison">
      <header><h2>{ru ? "Ответ — это конец разговора. Запись доказательств — его начало." : "An answer ends the conversation. An evidence record begins it."}</h2><p>{ru ? "Обычный LLM-only сценарий оставляет красивую формулировку. Claim Trail оставляет объекты, которые можно открыть, пересчитать и оспорить." : "A conventional LLM-only flow leaves polished prose. Claim Trail leaves objects you can open, recalculate, and challenge."}</p></header>
      <div className="comparison-ledger">
        <article><h3>LLM-only</h3><p>{ru ? "Ответ без проверяемого маршрута" : "An answer without an inspectable route"}</p><ul><li>{ru ? "Цитата может быть пересказом" : "A quotation may be paraphrased"}</li><li>{ru ? "Повторные публикации выглядят независимыми" : "Reprints can look independent"}</li><li>{ru ? "Изменение страницы остаётся невидимым" : "Page changes stay invisible"}</li></ul><span className="comparison-end">{ru ? "Текст ответа" : "Answer text"}</span></article>
        <article className="comparison-auditable"><h3>Claim Trail</h3><p>{ru ? "Маршрут, который можно проверить" : "A route you can inspect"}</p><ol><li><span>01</span>{ru ? "Атомарный тезис" : "Atomic claim"}</li><li><span>02</span>{ru ? "Версия страницы" : "Page version"}</li><li><span>03</span>{ru ? "Точная цитата" : "Exact quotation"}</li><li><span>04</span>{ru ? "Связь + происхождение" : "Relation + provenance"}</li></ol><Link href="/methodology">{ru ? "Посмотреть метод" : "Read the method"} →</Link></article>
      </div>
    </section>

    <section className="landing-benchmark">
      <div className="benchmark-intro"><h2>{ru ? "Проверяем механизм, а не продаём магическую точность." : "We test the mechanism, not sell magical accuracy."}</h2><p>{ru ? <>Один код считает метрики в тестах, панели оценки и технической записке. {report.caseCount} сохранённых сценариев проверяют контракт реализации; это не оценка всего открытого интернета.</> : <>The same code calculates metrics in tests, dashboard, and paper. {report.caseCount} stored scenarios verify the implementation contract; this is not an estimate of the entire open web.</>}</p><Link href="/evaluation">{ru ? "Открыть панель оценки" : "Open the evaluation dashboard"} →</Link></div>
      <div className="benchmark-ledger" role="table" aria-label={ru ? "Сравнение F1" : "F1 comparison"}>
        <div className="benchmark-row benchmark-head" role="row"><span role="columnheader">{ru ? "Метод" : "Method"}</span><span role="columnheader">{ru ? "F1 классификации" : "Classification F1"}</span><span role="columnheader">{ru ? "F1 точного извлечения" : "Exact extraction F1"}</span></div>
        <div className="benchmark-row benchmark-primary" role="row"><strong role="cell">Claim Trail</strong><span role="cell">{percent(report.claimTrail.classification.f1)}</span><span role="cell">{percent(report.claimTrail.extraction.f1)}</span></div>
        <div className="benchmark-row" role="row"><strong role="cell">LLM-only-style</strong><span role="cell">{percent(report.llmOnly.classification.f1)}</span><span role="cell">{percent(report.llmOnly.extraction.f1)}</span></div>
        <small>{report.benchmarkVersion} · {ru ? "локальный тест контрактов" : "local contract benchmark"}</small>
      </div>
    </section>

    <section className="landing-cases"><div className="section-heading"><div><h2>{ru ? "Три дела. Три разных исхода." : "Three cases. Three different outcomes."}</h2><p>{ru ? "Не скриншоты успеха: каждый кейс открывается как полноценный сохранённый анализ." : "Not success-story screenshots: every case opens as a complete saved analysis."}</p></div></div><div className="landing-case-grid">{cases.map((item, index) => <Link href={"/analyses/demo:" + item.id} className={"landing-case" + (index === 0 ? " landing-case-feature" : "")} key={item.id}><span>{item.index} / {item.verdict}</span><div><h3>{item.title}</h3><p>{item.detail}</p></div><b>{ru ? "Изучить доказательства" : "Inspect the evidence"} →</b></Link>)}</div></section>

    <section className="landing-artifact">
      <div><h2>{ru ? "Анализ, который переживёт изменение страницы." : "An analysis that survives a changing page."}</h2><p>{ru ? "Канонический URL, SHA-256 и сходство текста объединяют дубликаты и цепочки перепечаток. Снимок сохраняет вход, конфигурацию, версии страниц, цитаты, граф и отчёт выполнения." : "Canonical URL, SHA-256, and text similarity group duplicates and reprint chains. The snapshot preserves input, configuration, page versions, quotations, graph, and run report."}</p><p>{ru ? "Повторы не становятся независимыми голосами, а новая версия источника связывается с предыдущей." : "Reprints do not become independent votes, and a new source version links back to the previous one."}</p></div>
      <pre aria-label={ru ? "Состав воспроизводимого снимка" : "Reproducible snapshot contents"}><code>{["analysis.snapshot.json", "{", "  \"claim\": \"…\",", "  \"configHash\": \"sha256:…\",", "  \"pageVersions\": [\"…\"],", "  \"exactFragments\": [\"…\"],", "  \"lineageClusters\": [\"…\"],", "  \"runReport\": { \"status\": \"completed\" }", "}"].join("\n")}</code></pre>
    </section>

    <section className="research-boundary landing-boundary"><div><h2>{ru ? "Никакой абсолютной истины. Максимум проверяемости." : "No absolute truth. Maximum inspectability."}</h2><p>{ru ? "Claim Trail не обходит закрытые источники и не выдаёт уверенность классификатора за вероятность правды. Он делает видимыми происхождение данных, ограничения и неопределённость." : "Claim Trail does not bypass restricted sources or present classifier confidence as truth probability. It makes provenance, limitations, and uncertainty visible."}</p></div><div><Link href="/paper">{ru ? "Техническая записка" : "Technical paper"} →</Link><Link href="/analyze">{ru ? "Запустить анализ" : "Run an analysis"} →</Link></div></section>
  </div>;
}

function EvidenceTheatre({ ru }: { ru: boolean }) {
  return <figure className="evidence-theatre" aria-label={ru ? "Пример проверяемого маршрута: источник NASA содержит точную цитату, которая опровергает утверждение о Солнце" : "An inspectable route example: a NASA source contains an exact quotation that refutes the claim about the Sun"}>
    <figcaption><span>{ru ? "СНИМОК ДОКАЗАТЕЛЬСТВА" : "EVIDENCE SNAPSHOT"}</span><b>{ru ? "СТРАНИЦА 02 / 04" : "PAGE 02 / 04"}</b></figcaption>
    <ol className="ledger-glance" aria-label={ru ? "Краткий маршрут доказательства" : "Evidence route at a glance"}>
      <li>{ru ? "ИСТОЧНИК" : "SOURCE"}</li>
      <li>{ru ? "ТОЧНАЯ ЦИТАТА" : "EXACT QUOTE"}</li>
      <li>{ru ? "УТВЕРЖДЕНИЕ" : "CLAIM"}</li>
      <li className="refutes">{ru ? "ОПРОВЕРГАЕТ" : "REFUTES"}</li>
    </ol>
    <div className="ledger-tabs" aria-hidden="true">
      <span>{ru ? "ДЕКОМПОЗИЦИЯ" : "DECOMPOSE"} <b>01</b></span>
      <span className="active">{ru ? "СНИМОК" : "SNAPSHOT"} <b>02</b></span>
      <span>{ru ? "ВАЛИДАЦИЯ" : "VALIDATE"} <b>03</b></span>
      <span>{ru ? "ГРАФ" : "GRAPH"} <b>04</b></span>
    </div>
    <div className="theatre-stage">
      <ol className="evidence-route">
        <li className="route-source"><span className="route-index">01</span><article><span>{ru ? "ПЕРВОИСТОЧНИК" : "PRIMARY SOURCE"}</span><strong>NASA Science</strong><small>science.nasa.gov/sun/</small><dl><div><dt>{ru ? "ВЕРСИЯ СТРАНИЦЫ" : "PAGE VERSION"}</dt><dd>{ru ? "Сохранённая версия" : "Stored version"}</dd></div><div><dt>{ru ? "ФРАГМЕНТ" : "FRAGMENT"}</dt><dd>{ru ? "Зафиксирован" : "Captured"}</dd></div></dl></article></li>
        <li className="route-quote"><span className="route-index">02</span><article><span>{ru ? "ТОЧНАЯ ЦИТАТА" : "EXACT QUOTATION"}</span><blockquote>“The Sun is <mark>a star</mark>, a hot ball of glowing gases <mark>at the heart of our solar system</mark>.”</blockquote></article><em>{ru ? "Выделен точный фрагмент" : "Exact fragment marked"}</em></li>
        <li className="route-claim"><span className="route-index">03</span><article><span>{ru ? "УТВЕРЖДЕНИЕ" : "CLAIM"}</span><strong>{ru ? "Солнце — планета Солнечной системы." : "The Sun is a planet in the Solar System."}</strong></article></li>
        <li className="route-verdict"><span className="route-index">04</span><article><span>{ru ? "СВЯЗЬ" : "RELATION"}</span><b>{ru ? "ОПРОВЕРГАЕТ" : "REFUTES"}</b><p>{ru ? "Цитата прямо описывает Солнце как звезду, а не планету." : "The quotation identifies the Sun as a star rather than a planet."}</p></article></li>
      </ol>
      <aside className="folio-tab" aria-hidden="true"><span>demo:<br/>sun-planet</span><b>FOLIO<br/>02</b><i>SHA-256</i></aside>
    </div>
    <footer><span>{ru ? "ПРОВЕРКА ТОЧНОГО СОВПАДЕНИЯ" : "EXACT-MATCH GATE"}</span><strong>{ru ? "ПРОЙДЕНА" : "VALIDATED"}</strong></footer>
  </figure>;
}

export function TechnicalPaperPage({ report }: { report: Report }) {
  const { language } = useLanguage(); const ru = language === "ru";
  return <article className="paper-page"><header><h1>Claim Trail: {ru ? "проверяемое происхождение доказательств против непроверяемой базовой модели LLM-only" : "auditable evidence provenance versus an unvalidated LLM-only-style baseline"}</h1><p>{ru ? `Короткая техническая записка по ${report.benchmarkVersion}. Полная версия хранится в docs/technical-paper.md.` : `A concise technical note for ${report.benchmarkVersion}. The full version lives in docs/technical-paper.md.`}</p></header><section><h2>{ru ? "Аннотация" : "Abstract"}</h2><p>{ru ? `Мы оцениваем извлечение точных доказательств и классификацию отношений на ${report.caseCount} версионированных офлайн-сценариях. Claim Trail достигает ${percent(report.claimTrail.classification.f1)} F1 классификации и ${percent(report.claimTrail.extraction.f1)} F1 извлечения на этом тесте контрактов; детерминированная базовая модель LLM-only-style — ${percent(report.llmOnly.classification.f1)} и ${percent(report.llmOnly.extraction.f1)}. Результат проверяет соблюдение контрактов, но не измеряет обобщение на открытом интернете.` : `We evaluate exact-evidence extraction and relation classification on ${report.caseCount} versioned offline scenarios. Claim Trail reaches ${percent(report.claimTrail.classification.f1)} classification F1 and ${percent(report.claimTrail.extraction.f1)} extraction F1 on this contract benchmark; the deterministic LLM-only-style baseline reaches ${percent(report.llmOnly.classification.f1)} and ${percent(report.llmOnly.extraction.f1)}. This verifies contract behavior, not open-web generalization.`}</p></section><section><h2>{ru ? "Метод" : "Method"}</h2><p>{ru ? "Микроусреднённые точность, полнота и F1 считаются по множествам эталонных и предсказанных отношений. Извлечение засчитывается только при точном нормализованном совпадении цитаты. Claim Trail проверяет точное совпадение; базовая модель доверяет сформулированному тексту без проверки происхождения." : "Micro precision/recall/F1 compare gold and predicted relation sets. Extraction counts only an exact normalized quotation match. Claim Trail applies an exact-match gate; the baseline trusts generated wording without provenance validation."}</p></section><section><h2>{ru ? "Ограничения" : "Limitations"}</h2><p>{ru ? "Набор мал, намеренно покрывает известные ветви контракта и использует сохранённые тексты. Базовая модель — воспроизводимая модель поведения, а не актуальный замер конкретной коммерческой LLM. Следующий этап — независимая разметка, несколько разметчиков и слепая оценка реальных запусков." : "The dataset is small, intentionally covers known contract branches, and uses stored text. The baseline is a reproducible behavioral proxy, not a current measurement of a named commercial LLM. Next steps are independent annotation, multiple annotators, and a blinded live evaluation."}</p></section><footer><Link href="/evaluation">{ru ? "Интерактивные метрики" : "Interactive metrics"} →</Link></footer></article>;
}
