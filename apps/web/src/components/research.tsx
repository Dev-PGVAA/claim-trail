"use client";

import Link from "next/link";
import type { evaluateBenchmark } from "@claim/evaluation";
import { useLanguage } from "./i18n";
import { demoRu } from "./demo-copy";

type Report = ReturnType<typeof evaluateBenchmark>;

const sprintDocs = "https://github.com/Dev-PGVAA/claim-trail/blob/HEAD/docs/feasibility-sprint.md";
const sprintResults = "https://github.com/Dev-PGVAA/claim-trail/blob/HEAD/artifacts/feasibility-sprint/results.json";

export function EvaluationDashboard({ report }: { report: Report }) {
  const { label, language, message } = useLanguage();
  const ru = language === "ru";
  const sprint = report.averitecSprint;

  return <div className="research-page evaluation-page">
    <header className="research-heading">
      <h1>{ru ? "Проверки контракта отдельно от живых измерений." : "Contract checks kept strictly separate from live measurements."}</h1>
      <p>
        {ru
          ? `Эта страница разделяет три уровня: (1) автоматические проверки структуры на ${report.caseCount} сохранённых фикстурах, (2) контролируемые проверки механизмов на реальном коде и (3) результаты слепого спринта по реальным утверждениям. Офлайн-фикстуры не выдаются за сравнение с живыми LLM.`
          : `This page separates three layers: (1) automated structural checks across ${report.caseCount} stored fixtures, (2) controlled mechanism runs on real code paths, and (3) results from the blinded live feasibility sprint. Offline fixtures are never presented as a live-LLM accuracy benchmark.`}
      </p>
    </header>

    {/* Layer 1: Contract checks */}
    <section className="benchmark-scope">
      <strong>{report.contractSummary.passedFixtures}/{report.contractSummary.totalFixtures}</strong>
      <p>{ru ? "контрактных фикстур прошли все инварианты" : "contract fixtures passed all invariants"}</p>
      <span>{message(report.scope)}</span>
    </section>

    <section className="contract-check-strip" aria-label={ru ? "Сводка контрактных проверок" : "Contract checks summary"}>
      <article>
        <span>01 · {ru ? "ФИКСТУРЫ" : "FIXTURES"}</span>
        <strong>{report.contractSummary.passedFixtures}/{report.contractSummary.totalFixtures}</strong>
        <p>{ru ? "Точное число узлов, ролей первоисточников, валидных связей и отсутствие противоречий на одной строке." : "Exact node counts, primary states, valid relations, and zero contradictory reuse of identical text."}</p>
      </article>
      <article>
        <span>02 · PROV JSON-LD</span>
        <strong>{report.contractSummary.provLinksResolvedFixtures}/{report.contractSummary.totalFixtures}</strong>
        <p>{ru ? "Каждая внутренняя ссылка в графе PROV разрешается в объявленный узел." : "Every internal PROV JSON-LD reference resolves to a declared entity ID."}</p>
      </article>
      <article>
        <span>03 · {ru ? "СЦЕНАРИЙ «БЕЗ ГРУППЫ»" : "WHAT-IF PURITY"}</span>
        <strong>{report.mechanisms.counterfactualPurity.passed ? (ru ? "Пройден" : "Passed") : (ru ? "Сбой" : "Failed")}</strong>
        <p>{ru ? "Пересчёт исключает целую группу копий и не изменяет сохранённый снимок." : "Recalculation excludes entire copy groups without mutating the saved snapshot."}</p>
      </article>
      <article>
        <span>04 · {ru ? "ЗАЩИТА ПРОБЕЛОВ" : "GAP GUARD"}</span>
        <strong>{report.mechanisms.gapGuardBlocksFabrication ? (ru ? "Активна" : "Active") : (ru ? "Сбой" : "Failed")}</strong>
        <p>{ru ? "Пробел без подтверждённой цитаты нельзя вручную перевести в SUPPORTS или REFUTES." : "A gap without a validated quote cannot be manually turned into SUPPORTS or REFUTES."}</p>
      </article>
    </section>

    <section className="evaluation-table">
      <div className="section-heading">
        <div>
          <h2>{ru ? "1. Проверки структуры по фикстурам" : "1. Structural contract checks by fixture"}</h2>
          <p>{ru ? "Каждый сценарий проверяется на точный статус, число узлов, роль первоисточника и целостность ссылок PROV." : "Each fixture is checked for exact status, node count, primary-source state, and PROV reference integrity."}</p>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{ru ? "Сценарий" : "Fixture"}</th>
              <th>{ru ? "Статус" : "Status"}</th>
              <th>{ru ? "Узлы" : "Nodes"}</th>
              <th>{ru ? "Первоисточник" : "Primary"}</th>
              <th>{ru ? "Связи" : "Relations"}</th>
              <th>PROV-LD</th>
            </tr>
          </thead>
          <tbody>
            {report.cases.map((item) => (
              <tr key={item.id}>
                <td><Link href={`/analyses/demo:${item.id}`}>{ru ? demoRu[item.id]?.title ?? item.title : item.title}</Link></td>
                <td>{label(item.status)}</td>
                <td>{item.nodeCount}/{item.expectedNodes}</td>
                <td>{label(item.primaryState)}</td>
                <td>{item.evidenceRelations.map(label).join(" + ")}</td>
                <td>{item.provValid ? (ru ? "валиден" : "valid") : (ru ? "ошибка" : "invalid")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    {/* Layer 2: Real mechanism illustrations */}
    <section className="evaluation-table">
      <div className="section-heading">
        <div>
          <h2>{ru ? "2. Иллюстрации механизмов (реальные режимы на одних входах)" : "2. Mechanism illustrations (real code paths on identical inputs)"}</h2>
          <p>{ru ? "Здесь запускаются реальные ветки алгоритма на сохранённых снимках — это проверка механики, а не оценка точности моделей в интернете." : "Real algorithm modes executed on the same stored inputs—this illustrates mechanism behavior, not live open-web model quality."}</p>
        </div>
      </div>

      <div className="mechanism-callout-grid">
        <article className="metric-panel">
          <header>
            <h2>{ru ? "Гейт дословной цитаты" : "Verbatim quote gate"}</h2>
            <p>{ru ? "Мутация: пересказ + изменённое число" : "Mutation: paraphrase + altered number"}</p>
          </header>
          <p className="mechanism-copy">
            {ru
              ? `Проверено ${report.mechanisms.paraphraseGate.testedMutations} изменённых цитат. С проверкой дословного совпадения отклонено ${report.mechanisms.paraphraseGate.rejectedByGate}/${report.mechanisms.paraphraseGate.testedMutations}; без проверки все ${report.mechanisms.paraphraseGate.admittedWithoutGate} попали бы в граф.`
              : `Tested ${report.mechanisms.paraphraseGate.testedMutations} mutated quotes. With the verbatim gate enabled, ${report.mechanisms.paraphraseGate.rejectedByGate}/${report.mechanisms.paraphraseGate.testedMutations} are rejected; without the gate, all ${report.mechanisms.paraphraseGate.admittedWithoutGate} would enter the graph.`}
          </p>
        </article>

        <article className="metric-panel">
          <header>
            <h2>{ru ? "Группировка копий и перепечаток" : "Copy & reprint grouping"}</h2>
            <p>{ru ? "calculateEvidenceSummary с lineage против сырого счёта" : "calculateEvidenceSummary with lineage vs raw unclustered count"}</p>
          </header>
          <div className="table-scroll">
            <table className="mini-table">
              <thead>
                <tr>
                  <th>{ru ? "Сценарий" : "Case"}</th>
                  <th>{ru ? "Страниц" : "Pages"}</th>
                  <th>{ru ? "Групп (с группировкой)" : "Groups (deduped)"}</th>
                  <th>{ru ? "Без группировки" : "Raw count"}</th>
                </tr>
              </thead>
              <tbody>
                {report.mechanisms.clusterDeduplication.map((row) => (
                  <tr key={row.id}>
                    <td><Link href={`/analyses/demo:${row.id}`}>{ru ? demoRu[row.id]?.title ?? row.title : row.title}</Link></td>
                    <td>{row.loadedSources}</td>
                    <td>{row.availableGroupsWithDeduplication} ({ru ? `с арг.: ${row.argumentGroupsWithDeduplication}` : `args: ${row.argumentGroupsWithDeduplication}`})</td>
                    <td>{row.availableGroupsWithoutDeduplication} ({ru ? `с арг.: ${row.argumentGroupsWithoutDeduplication}` : `args: ${row.argumentGroupsWithoutDeduplication}`})</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    </section>

    {/* Layer 3: Live measurements & blinded sprint */}
    <section id="averitec-sprint" className="evaluation-table">
      <div className="section-heading">
        <div>
          <h2>{ru ? "3. Живые измерения: слепой спринт (5 кейсов AVeriTeC)" : "3. Live measurements: blinded sprint (5 AVeriTeC cases)"}</h2>
          <p>
            {ru
              ? "Исследовательский вопрос: сколько ошибочных ссылок отсеивает требование дословной цитаты и сколько полезных аргументов при этом теряется?"
              : sprint.researchQuestion}
          </p>
        </div>
        <span>{ru ? "Сузить проверку" : "Narrow the evaluation"}</span>
      </div>
      <p>
        {ru
          ? `Все ${sprint.cases.length} штатных анализов завершились частично. Из ${sprint.primary.fetchAttempts} попыток загрузки ни одна не дала пригодного снимка. Диагностический повтор сохранил ${sprint.diagnostic.usableSnapshots} снимок за ${sprint.diagnostic.fetchAttempts} попыток.`
          : `All ${sprint.cases.length} primary analyses were partial. None of the ${sprint.primary.fetchAttempts} fetch attempts yielded a usable snapshot. The diagnostic repeat saved ${sprint.diagnostic.usableSnapshots} snapshot in ${sprint.diagnostic.fetchAttempts} attempts.`}
      </p>
      <p>
        {ru
          ? "В кейсе о продовольственном законопроекте Новой Зеландии лимит индексированного ввода исключил нужный абзац. Режим свободной цитаты увидел этот абзац и вернул одну дословную цитату. Эталонные метки остаются запечатанными."
          : "For the New Zealand Food Bill claim, the indexed input cap excluded a relevant passage. The free-quote mode saw that passage and returned one verbatim match. Gold labels remain sealed."}
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{ru ? "Код" : "ID"}</th>
              <th>{ru ? "Утверждение (слепой запуск)" : "Claim (blind run)"}</th>
              <th>{ru ? "Эталонная метка" : "Gold label"}</th>
              <th>{ru ? "Штатный прогон" : "Primary run"}</th>
            </tr>
          </thead>
          <tbody>
            {sprint.cases.map((item) => (
              <tr key={item.id}>
                <td><code>{item.id}</code></td>
                <td>{item.claim}</td>
                <td>{ru ? "Запечатано" : "Sealed"}</td>
                <td>{label(item.status)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p><a href={sprintDocs}>{ru ? "Протокол и разбор" : "Protocol and findings"}</a> · <a href={sprintResults}>{ru ? "Записи прогонов" : "Run records"}</a></p>
      <small>{sprint.attribution}</small>
    </section>

    <section className="evaluation-table">
      <div className="section-heading">
        <div>
          <h2>{ru ? "Реестр отрицательных результатов" : "Negative-results register"}</h2>
          <p>{ru ? "Сбои и случаи, где граф не помогает, публикуются рядом с проверками." : "Failures and cases where the graph does not help are published alongside checks."}</p>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>{ru ? "Категория" : "Category"}</th>
              <th>{ru ? "Статус" : "Status"}</th>
              <th>{ru ? "Кейсы" : "Cases"}</th>
              <th>{ru ? "Граница" : "Boundary"}</th>
            </tr>
          </thead>
          <tbody>
            {report.negativeResults.map((item) => (
              <tr key={item.category}>
                <td>{label(item.category)}</td>
                <td>{label(item.status)}</td>
                <td>{item.caseIds.join(", ") || "—"}</td>
                <td>{message(item.note)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <section className="research-boundary">
      <h2>{ru ? "Скорость: честный замер реальных запусков" : "Latency: honest live-run measurements"}</h2>
      {report.latency.status === "measured" ? (
        <p>{ru ? `Медиана ранней половины: ${report.latency.baselineMedianMs} мс; поздней: ${report.latency.currentMedianMs} мс; изменение: ${report.latency.changePercent!.toFixed(1)}%.` : `Earlier-half median: ${report.latency.baselineMedianMs} ms; later-half median: ${report.latency.currentMedianMs} ms; change: ${report.latency.changePercent!.toFixed(1)}%.`}</p>
      ) : (
        <p>{ru ? `Пока недостаточно сопоставимых данных реальных запусков: ${report.latency.samples.length}/${report.latency.minimumSamples}. Интерфейс не подставляет вымышленные цифры.` : `Not enough comparable live data yet: ${report.latency.samples.length}/${report.latency.minimumSamples} runs. The interface does not substitute invented numbers.`}</p>
      )}
      <p>{report.latency.providerSignature ? `${ru ? "Конфигурация" : "Configuration"}: ${report.latency.providerSignature}. ` : ""}{ru ? "Сравниваются только запуски одной пары поиска и модели; каждый запуск сохраняет раздельные тайминги загрузки, классификации и проверки цитат." : "Only runs with the same search/model pair are compared; every run stores separate timings for fetch, classification, and quote validation."}</p>
      <Link href="/paper">{ru ? "Открыть техническую записку" : "Open the technical note"} →</Link>
    </section>
  </div>;
}

export function PublicProjectPage({ report }: { report: Report }) {
  const { language } = useLanguage();
  const ru = language === "ru";
  const cases = [
    {
      id: report.instructionalDemoId,
      index: "01",
      verdict: ru ? "УЧЕБНЫЙ ПРИМЕР · «БЕЗ ИСТОЧНИКА»" : "INSTRUCTIONAL · WHAT-IF DEMO",
      title: ru ? "Что изменится без группы копий? (дата открытия моста)" : "What changes without a copy group? (bridge opening date)",
      detail: ru
        ? "3 вымышленные публикации → 2 группы → расхождение. Временно исключите две копии одним кликом и посмотрите, какой аргумент останется."
        : "3 fictional notices → 2 groups → conflicting evidence. Exclude both copies in one click to see which argument remains.",
    },
    {
      id: "mariner-4",
      index: "02",
      verdict: ru ? "ПОДДЕРЖКА" : "SUPPORTED",
      title: ru ? "Mariner 4 вернул первые снимки Марса крупным планом" : "Mariner 4 returned the first close-up images of Mars",
      detail: ru ? "Первоисточник NASA и дословная подтверждающая цитата в сохранённом снимке." : "A NASA primary source and a verbatim supporting quotation in the saved snapshot.",
    },
    {
      id: "sun-planet",
      index: "03",
      verdict: ru ? "ОПРОВЕРЖЕНИЕ" : "REFUTED",
      title: ru ? "Солнце — планета Солнечной системы" : "The Sun is a planet in the Solar System",
      detail: ru ? "Первоисточник NASA прямо определяет Солнце как звезду." : "A NASA primary source explicitly identifies the Sun as a star.",
    },
    {
      id: "pluto-planets",
      index: "04",
      verdict: ru ? "РАСХОЖДЕНИЕ" : "MIXED",
      title: ru ? "Классификация Плутона как планеты" : "Pluto’s classification as a planet",
      detail: ru ? "Решение МАС 2006 года и геофизическое определение разнесены на отдельные источники и контекст." : "The 2006 IAU resolution and the geophysical definition are separated into distinct sources and context.",
    },
  ];

  return <div className="research-page project-page">
    <section className="landing-hero evidence-desk-hero">
      <aside className="desk-index" aria-hidden="true"><span>CT-01</span><b>EVIDENCE DESK</b><i/></aside>
      <div className="landing-hero-copy">
        <h1 className={`hero-thesis ${ru ? "is-ru" : "is-en"}`}>{ru ? "Факт без адреса — только мнение." : "A fact without an address is only an opinion."}</h1>
        <div className="desk-record"><span>{ru ? "ЛЕДЖЕР ДОКАЗАТЕЛЬСТВ" : "EVIDENCE LEDGER"}</span><b>v3.1</b></div>
        <p>{ru ? "Claim Trail не выносит вердикт вместо читателя. Он показывает, какие дословные цитаты поддерживают тезис, какие страницы исключены и что останется без сильнейшей группы источников." : "Claim Trail does not issue a truth verdict. It shows which verbatim quotations support a claim, which pages were excluded, and what remains without the strongest source group."}</p>
        <div className="hero-actions">
          <Link href="/analyze" className="primary-action">{ru ? "Проверить утверждение" : "Trace a claim"} →</Link>
          <Link href={`/analyses/demo:${report.instructionalDemoId}`} className="text-action">{ru ? "Попробовать «Без этого источника»" : "Try “Without this source”"}</Link>
        </div>
        <dl className="landing-facts">
          <div><dt>{ru ? "Набор проверок" : "Contract suite"}</dt><dd>{report.benchmarkVersion}</dd></div>
          <div><dt>{ru ? "Офлайн-фикстуры" : "Offline fixtures"}</dt><dd>{report.contractSummary.passedFixtures}/{report.contractSummary.totalFixtures}</dd></div>
          <div><dt>{ru ? "Целостность" : "Integrity"}</dt><dd>SHA-256 · PROV-LD</dd></div>
        </dl>
      </div>
      <EvidenceTheatre ru={ru}/>
    </section>

    <ol className="landing-process" aria-label={ru ? "Этапы анализа" : "Analysis stages"}>{[
      [ru ? "Декомпозиция" : "Decompose", ru ? "Один проверяемый тезис" : "One testable claim"],
      [ru ? "Снимок" : "Snapshot", ru ? "Текст, URL и хеш" : "Text, URL, and hash"],
      [ru ? "Дословный гейт" : "Verbatim gate", ru ? "Точные координаты в тексте" : "Exact offsets in snapshot"],
      [ru ? "Проверка без группы" : "What-if check", ru ? "Устойчивость вывода к копиям" : "Sensitivity to source groups"],
    ].map(([title, detail], index) => <li key={title}><span>{String(index + 1).padStart(2, "0")}</span><div><strong>{title}</strong><small>{detail}</small></div></li>)}</ol>

    <section className="landing-comparison">
      <header>
        <h2>{ru ? "Ответ — это конец разговора. Запись доказательств — его начало." : "An answer ends the conversation. An evidence record begins it."}</h2>
        <p>{ru ? "Обычный ответ модели оставляет гладкую формулировку. Claim Trail оставляет сохранённые снимки, координаты цитат и пересчёт без любой группы источников." : "A conventional model reply leaves polished prose. Claim Trail leaves saved snapshots, exact quote offsets, and recalculation without any source group."}</p>
      </header>
      <div className="comparison-ledger">
        <article>
          <h3>{ru ? "Без маршрута происхождения" : "Without provenance"}</h3>
          <p>{ru ? "Ответ без проверяемой опоры" : "An answer without inspectable grounding"}</p>
          <ul>
            <li>{ru ? "Цитата может оказаться пересказом" : "A quotation may be a paraphrase"}</li>
            <li>{ru ? "Перепечатки выглядят как независимые голоса" : "Reprints look like independent votes"}</li>
            <li>{ru ? "Непонятно, на чём держится вывод" : "Hard to see which source sustains the state"}</li>
          </ul>
          <span className="comparison-end">{ru ? "Текст ответа" : "Answer text"}</span>
        </article>
        <article className="comparison-auditable">
          <h3>Claim Trail</h3>
          <p>{ru ? "Маршрут, который можно открыть и оспорить" : "A route you can open and challenge"}</p>
          <ol>
            <li><span>01</span>{ru ? "Атомарный тезис и снимок страницы" : "Atomic claim and saved snapshot"}</li>
            <li><span>02</span>{ru ? "Дословная цитата по координатам UTF-16" : "Verbatim quote at UTF-16 offsets"}</li>
            <li><span>03</span>{ru ? "Группировка копий и перепечаток" : "Grouping of copies and reprints"}</li>
            <li><span>04</span>{ru ? "Сценарий «Что изменится без этой группы?»" : "“What changes without this group?” simulation"}</li>
          </ol>
          <Link href="/methodology">{ru ? "Посмотреть метод" : "Read the method"} →</Link>
        </article>
      </div>
    </section>

    <section className="landing-benchmark">
      <div className="benchmark-intro">
        <h2>{ru ? "Контрактные проверки — без вымышленных процентов." : "Contract verification—without misleading percentages."}</h2>
        <p>
          {ru
            ? "На главной публикуются только проверяемые инварианты кода и честный статус живого спринта. Мы не сравниваем офлайн-фикстуры с живыми LLM в одной таблице."
            : "This overview publishes only executable code invariants and the honest status of the live sprint. Offline fixtures are never mixed with live LLM accuracy claims."}
        </p>
        <Link href="/evaluation">{ru ? "Открыть проверки и методологию" : "Open checks and methodology"} →</Link>
      </div>
      <div className="benchmark-ledger" role="table" aria-label={ru ? "Контрактные инварианты" : "Contract invariants"}>
        <div className="benchmark-row benchmark-head" role="row">
          <span role="columnheader">{ru ? "Проверка" : "Check"}</span>
          <span role="columnheader">{ru ? "Результат" : "Result"}</span>
          <span role="columnheader">{ru ? "Область" : "Scope"}</span>
        </div>
        <div className="benchmark-row benchmark-primary" role="row">
          <strong role="cell">{ru ? "Контрактные фикстуры + PROV-LD" : "Contract fixtures + PROV-LD"}</strong>
          <span role="cell">{report.contractSummary.passedFixtures}/{report.contractSummary.totalFixtures}</span>
          <span role="cell">{ru ? "офлайн" : "offline"}</span>
        </div>
        <div className="benchmark-row" role="row">
          <strong role="cell">{ru ? "Отсев пересказов гейтом" : "Paraphrase mutations rejected"}</strong>
          <span role="cell">{report.mechanisms.paraphraseGate.rejectedByGate}/{report.mechanisms.paraphraseGate.testedMutations}</span>
          <span role="cell">{ru ? "инвариант" : "invariant"}</span>
        </div>
        <div className="benchmark-row" role="row">
          <strong role="cell"><Link href="/evaluation#averitec-sprint">{ru ? "Слепой спринт AVeriTeC" : "Blind AVeriTeC sprint"}</Link></strong>
          <span role="cell">{ru ? "Прогоны" : "Runs"} {report.averitecSprint.cases.length}/{report.averitecSprint.cases.length}</span>
          <span role="cell">{ru ? "Все частичные" : "All partial"}</span>
        </div>
        <small>{report.benchmarkVersion} · {ru ? "проверки контракта ≠ оценка открытого интернета" : "contract checks ≠ open-web generalization"}</small>
      </div>
    </section>

    <section className="landing-cases">
      <div className="section-heading">
        <div>
          <h2>{ru ? "Откройте и проверьте на живом примере." : "Open and test an interactive case."}</h2>
          <p>{ru ? "Учебный пример (вымышленные объявления) для демонстрации сценария «Без источника» и три контрактных дела." : "An explicitly fictional instructional example for the what-if workflow, alongside three contract cases."}</p>
        </div>
      </div>
      <div className="landing-case-grid">
        {cases.map((item, index) => (
          <Link href={"/analyses/demo:" + item.id} className={"landing-case" + (index === 0 ? " landing-case-feature" : "")} key={item.id}>
            <span>{item.index} / {item.verdict}</span>
            <div><h3>{item.title}</h3><p>{item.detail}</p></div>
            <b>{ru ? "Открыть разбор" : "Inspect the case"} →</b>
          </Link>
        ))}
      </div>
    </section>

    <section className="landing-artifact">
      <div>
        <h2>{ru ? "Анализ, который переживёт изменение страницы." : "An analysis that survives a changing page."}</h2>
        <p>{ru ? "Канонический URL, SHA-256 и сходство текста объединяют дубликаты и цепочки перепечаток. Снимок сохраняет вход, поисковый запрос, версии страниц, дословные цитаты, граф и отчёт с раздельными таймингами." : "Canonical URL, SHA-256, and text similarity group duplicates and reprint chains. The snapshot preserves input, search query, page versions, verbatim quotations, graph, and separate stage timings."}</p>
        <p>{ru ? "Повторы не становятся отдельными группами, а любая цитата открывается прямо в сохранённом снимке страницы." : "Reprints do not multiply publication groups, and every quotation opens directly inside the saved page snapshot."}</p>
      </div>
      <pre aria-label={ru ? "Состав воспроизводимого снимка" : "Reproducible snapshot contents"}><code>{["analysis.snapshot.json", "{", "  \"claim\": \"…\",", "  \"configHash\": \"sha256:…\",", "  \"pageVersions\": [\"…\"],", "  \"exactFragments\": [\"UTF-16 [start, end)\"],", "  \"lineageClusters\": [\"…\"],", "  \"runReport\": { \"quoteMode\": \"indexed_passage\" }", "}"].join("\n")}</code></pre>
    </section>

    <section className="research-boundary landing-boundary">
      <div>
        <h2>{ru ? "Никакой абсолютной истины. Максимум проверяемости." : "No absolute truth. Maximum inspectability."}</h2>
        <p>{ru ? "Claim Trail не обходит закрытые источники и не показывает вымышленные проценты уверенности. Он делает видимыми происхождение данных, причины исключений и границы вывода." : "Claim Trail does not bypass restricted sources or display fabricated confidence percentages. It keeps provenance, exclusion reasons, and evidence boundaries visible."}</p>
      </div>
      <div>
        <Link href="/paper">{ru ? "Техническая записка" : "Technical note"} →</Link>
        <Link href="/analyze">{ru ? "Запустить анализ" : "Run an analysis"} →</Link>
      </div>
    </section>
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
  const { language } = useLanguage();
  const ru = language === "ru";
  return <article className="paper-page">
    <header>
      <h1>Claim Trail: {ru ? "проверяемый маршрут цитат, группировка копий и анализ чувствительности к источникам" : "verifiable quotation trails, copy grouping, and source-group sensitivity"}</h1>
      <p>{ru ? `Техническая записка по ${report.benchmarkVersion}. Полный текст хранится в docs/technical-paper.md.` : `Technical note for ${report.benchmarkVersion}. Full text lives in docs/technical-paper.md.`}</p>
    </header>
    <section>
      <h2>{ru ? "Постановка задачи" : "Problem & Design"}</h2>
      <p>
        {ru
          ? "Claim Trail разделяет задачу извлечения на два шага: сервер нумерует непрерывные фрагменты сохранённого снимка страницы, а модель выбирает ID фрагмента и отношение (либо явно сообщает об отсутствии релевантной цитаты). Каждый принятый фрагмент проходит повторную сверку с readableText по полуоткрытым координатам UTF-16."
          : "Claim Trail splits extraction into two steps: the server numbers contiguous passages inside the saved page snapshot, and the model selects a passage ID and relation (or explicitly reports that no passage is relevant). Every accepted fragment is re-validated against readableText using half-open UTF-16 character ranges."}
      </p>
    </section>
    <section>
      <h2>{ru ? "Что уже проверено, а что нет" : "What is verified vs. not yet measured"}</h2>
      <p>
        {ru
          ? `Набор из ${report.caseCount} версионированных фикстур и 1 учебного примера проверяет инварианты реализации (${report.contractSummary.passedFixtures}/${report.contractSummary.totalFixtures} фикстур, ${report.contractSummary.provLinksResolvedFixtures}/${report.contractSummary.totalFixtures} валидных графов PROV-LD, ${report.mechanisms.paraphraseGate.rejectedByGate}/${report.mechanisms.paraphraseGate.testedMutations} отклонённых мутаций-пересказов). Эти проверки не измеряют качество на открытом интернете.`
          : `The suite of ${report.caseCount} versioned contract fixtures plus 1 instructional example verifies implementation invariants (${report.contractSummary.passedFixtures}/${report.contractSummary.totalFixtures} fixtures passing, ${report.contractSummary.provLinksResolvedFixtures}/${report.contractSummary.totalFixtures} valid PROV-LD graphs, ${report.mechanisms.paraphraseGate.rejectedByGate}/${report.mechanisms.paraphraseGate.testedMutations} mutated paraphrases rejected). These checks do not measure open-web generalization.`}
      </p>
    </section>
    <section>
      <h2>{ru ? "Результат слепого спринта" : "Blinded feasibility result"}</h2>
      <p>
        {ru
          ? "Пять штатных анализов AVeriTeC завершились частично. Диагностический повтор сравнил оба режима на одном снимке. Индексированный режим не получил нужный абзац из-за лимита сегментов, а режим свободной цитаты вернул дословное совпадение. Следующая проверка требует доступных источников и одинаковых видимых фрагментов для обоих режимов."
          : "Five primary AVeriTeC analyses were partial. The diagnostic repeat paired both modes on one snapshot. The passage cap excluded the relevant text from indexed mode, and free-quote mode returned a literal match. The next comparison needs working retrieval and identical visible passages in both modes."}
      </p>
      <p><Link href="/evaluation#averitec-sprint">{ru ? "Результаты слепого спринта" : "Blinded sprint findings"}</Link></p>
    </section>
    <footer><Link href="/evaluation">{ru ? "Перейти к проверкам и протоколу" : "Open checks and protocol"} →</Link></footer>
  </article>;
}
