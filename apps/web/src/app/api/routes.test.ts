import { afterEach, describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";
import { validateProvJsonLd } from "@claim/core";
import { GET as listAnalyses, POST as createAnalysis } from "./analyses/route";
import { POST as streamAnalysis } from "./analyses/stream/route";
import { GET as getAnalysis, DELETE as deleteAnalysis } from "./analyses/[id]/route";
import { PATCH as patchEdge } from "./analyses/[id]/edges/[edgeId]/route";
import { POST as revertEdge } from "./analyses/[id]/corrections/[edgeId]/revert/route";
import { GET as exportProv } from "./analyses/[id]/prov.json/route";
import { GET as exportMarkdown } from "./analyses/[id]/report.md/route";
import { POST as loadDemo } from "./demo-cases/[id]/load/route";

const originalPublicDemo = process.env.PUBLIC_DEMO_MODE;
const originalDb = process.env.DATABASE_URL;

afterEach(() => {
  if (originalPublicDemo === undefined) delete process.env.PUBLIC_DEMO_MODE;
  else process.env.PUBLIC_DEMO_MODE = originalPublicDemo;
  if (originalDb === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = originalDb;
});

describe("API route contracts (A6, C, D4, D5, E2)", () => {
  test("GET /api/analyses returns paginated lightweight summaries without readableText", async () => {
    delete process.env.PUBLIC_DEMO_MODE;
    delete process.env.DATABASE_URL;
    const response = await listAnalyses(new NextRequest("http://localhost:3000/api/analyses?limit=5&offset=0"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.analyses).toHaveLength(5);
    expect(body.total).toBeGreaterThanOrEqual(16);
    expect("readableText" in body.analyses[0]).toBe(false);
    expect("sources" in body.analyses[0]).toBe(false);
  });

  test("PATCH blocks turning fragment-less gap into SUPPORTS/REFUTES (422) and preserves fixture author on valid edit + revert", async () => {
    delete process.env.PUBLIC_DEMO_MODE;
    delete process.env.DATABASE_URL;

    // 1. Gap edge on demo:unknown-radio -> must reject with 422
    const gapGet = await getAnalysis(new NextRequest("http://localhost:3000/api/analyses/demo:unknown-radio"), { params: Promise.resolve({ id: "demo:unknown-radio" }) });
    const gapBody = await gapGet.json();
    const gapEdgeId = gapBody.analysis.edges[0].id as string;
    const gapPatch = await patchEdge(
      new NextRequest(`http://localhost:3000/api/analyses/demo:unknown-radio/edges/${gapEdgeId}`, {
        method: "PATCH",
        body: JSON.stringify({ relationType: "SUPPORTS", note: "Attempt" }),
      }),
      { params: Promise.resolve({ id: "demo:unknown-radio", edgeId: gapEdgeId }) },
    );
    expect(gapPatch.status).toBe(422);

    // 2. Editable copy of bridge demo -> edit -> load without reset preserves -> markdown & PROV valid -> revert restores fixture
    const copyRes = await loadDemo(
      new NextRequest("http://localhost:3000/api/demo-cases/bridge-opening-what-if/load", {
        method: "POST",
        body: JSON.stringify({ copy: true }),
      }),
      { params: Promise.resolve({ id: "bridge-opening-what-if" }) },
    );
    expect(copyRes.status).toBe(201);
    const copied = (await copyRes.json()).analysis;
    expect(copied.id).toStartWith("copy:bridge-opening-what-if:");

    const supportEdge = copied.edges.find((e: { relationType: string }) => e.relationType === "SUPPORTS");
    const editedRes = await patchEdge(
      new NextRequest(`http://localhost:3000/api/analyses/${copied.id}/edges/${supportEdge.id}`, {
        method: "PATCH",
        body: JSON.stringify({ relationType: "ADDS_CONTEXT", note: "Superseded by later transit notice" }),
      }),
      { params: Promise.resolve({ id: copied.id, edgeId: supportEdge.id }) },
    );
    expect(editedRes.status).toBe(200);
    const edited = (await editedRes.json()).analysis;
    const editedEdge = edited.edges.find((e: { id: string }) => e.id === supportEdge.id);
    expect(editedEdge.createdBy).toBe("manual");
    expect(editedEdge.originalCreatedBy).toBe("fixture");
    expect(editedEdge.note).toBe("Superseded by later transit notice");

    // Verify Markdown & PROV-LD exports on the edited copy
    const mdRes = await exportMarkdown(new NextRequest(`http://localhost:3000/api/analyses/${copied.id}/report.md`), { params: Promise.resolve({ id: copied.id }) });
    const md = await mdRes.text();
    expect(md).toContain("## Evidence arguments");
    expect(md).toContain("## Structural provenance links");
    expect(md).toContain("Manual note: Superseded by later transit notice");

    const provRes = await exportProv(new NextRequest(`http://localhost:3000/api/analyses/${copied.id}/prov.json`), { params: Promise.resolve({ id: copied.id }) });
    expect(validateProvJsonLd(await provRes.json())).toEqual({ ok: true, unresolvedIds: [] });

    // Revert restores fixture author & original explanation
    const revertRes = await revertEdge(
      new NextRequest(`http://localhost:3000/api/analyses/${copied.id}/corrections/${supportEdge.id}/revert`, { method: "POST" }),
      { params: Promise.resolve({ id: copied.id, edgeId: supportEdge.id }) },
    );
    expect(revertRes.status).toBe(200);
    const revertedEdge = (await revertRes.json()).analysis.edges.find((e: { id: string }) => e.id === supportEdge.id);
    expect(revertedEdge.relationType).toBe("SUPPORTS");
    expect(revertedEdge.createdBy).toBe("fixture");
    expect(revertedEdge.note).toBeNull();

    // Cleanup copy
    const delRes = await deleteAnalysis(new NextRequest(`http://localhost:3000/api/analyses/${copied.id}`, { method: "DELETE" }), { params: Promise.resolve({ id: copied.id }) });
    expect(delRes.status).toBe(204);
  });

  test("PUBLIC_DEMO_MODE=true enforces read-only fixed demos and blocks writes/deletes/live runs with 403", async () => {
    process.env.PUBLIC_DEMO_MODE = "true";

    const listRes = await listAnalyses(new NextRequest("http://localhost:3000/api/analyses"));
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.analyses.every((item: { id: string }) => item.id.startsWith("demo:"))).toBe(true);

    const hiddenRes = await getAnalysis(new NextRequest("http://localhost:3000/api/analyses/private-run-1"), { params: Promise.resolve({ id: "private-run-1" }) });
    expect(hiddenRes.status).toBe(404);

    const postRes = await createAnalysis(
      new NextRequest("http://localhost:3000/api/analyses", {
        method: "POST",
        body: JSON.stringify({ originalInput: "Voyager 1 entered interstellar space in 2012.", confirmedClaim: "Voyager 1 entered interstellar space in 2012." }),
      }),
    );
    expect(postRes.status).toBe(403);
    expect((await postRes.json()).error.code).toBe("PUBLIC_DEMO_READ_ONLY");

    const delRes = await deleteAnalysis(new NextRequest("http://localhost:3000/api/analyses/demo:mariner-4", { method: "DELETE" }), { params: Promise.resolve({ id: "demo:mariner-4" }) });
    expect(delRes.status).toBe(403);

    const patchRes = await patchEdge(
      new NextRequest("http://localhost:3000/api/analyses/demo:mariner-4/edges/mariner-4:evidence:1", { method: "PATCH", body: JSON.stringify({ relationType: "REFUTES" }) }),
      { params: Promise.resolve({ id: "demo:mariner-4", edgeId: "mariner-4:evidence:1" }) },
    );
    expect(patchRes.status).toBe(403);

    const streamBlockedRes = await streamAnalysis(
      new NextRequest("http://localhost:3000/api/analyses/stream", {
        method: "POST",
        body: JSON.stringify({ originalInput: "Voyager 1 entered interstellar space in 2012.", confirmedClaim: "Voyager 1 entered interstellar space in 2012." }),
      }),
    );
    expect(streamBlockedRes.status).toBe(403);
    expect((await streamBlockedRes.json()).error.code).toBe("PUBLIC_DEMO_READ_ONLY");
  });

  test("POST /api/analyses/stream validates payloads and streams progress + completion SSE events", async () => {
    delete process.env.PUBLIC_DEMO_MODE;
    delete process.env.DATABASE_URL;

    const invalidRes = await streamAnalysis(
      new NextRequest("http://localhost:3000/api/analyses/stream", {
        method: "POST",
        body: JSON.stringify({ originalInput: "short", confirmedClaim: "short" }),
      }),
    );
    expect(invalidRes.status).toBe(422);

    const streamRes = await streamAnalysis(
      new NextRequest("http://localhost:3000/api/analyses/stream", {
        method: "POST",
        body: JSON.stringify({
          originalInput: "Voyager 1 entered interstellar space in 2012.",
          confirmedClaim: "Voyager 1 entered interstellar space in 2012.",
          locale: "en",
        }),
      }),
    );
    expect(streamRes.status).toBe(200);
    expect(streamRes.headers.get("content-type")).toContain("text/event-stream");
    const raw = await streamRes.text();
    const events = raw
      .split("\n\n")
      .map((chunk) => chunk.trim())
      .filter((chunk) => chunk.startsWith("data:"))
      .map((chunk) => JSON.parse(chunk.slice(5).trim()));
    expect(events.some((ev) => ev.event === "complete" && ev.analysis?.confirmedClaim === "Voyager 1 entered interstellar space in 2012.")).toBe(true);
  });
});
