import { assert, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe as _describe } from "vitest";

const source = readFileSync(path.resolve(process.cwd(), "entrypoints/sidepanel/main.tsx"), "utf8");

function bodyOf(marker: string, endMarker: string): string {
  const start = source.indexOf(marker);
  assert(start >= 0, marker);
  const end = source.indexOf(endMarker, start);
  assert(end > start, endMarker);
  return source.slice(start, end);
}

describe("ordinary Chat source return wiring", () => {
  it("renders one visible explicit user action for the whole-page return", () => {
    expect(source).toContain('data-testid="return-to-source"');
    expect(source).toContain("onClick={() => void performSourceReturn()}");
    expect(source).toContain("整页返回，不定位到具体段落");
  });

  it("drives the same visible action from the E2E bridge", () => {
    const command = source.slice(source.indexOf('if (command.action === "return_to_source")'));
    expect(command).toContain("return-to-source");
    expect(command).toContain("button.click();");
    expect(command).toContain("boundSourcePresent");
  });

  it("keeps the Mindmap source card probe and its jumpback semantics untouched", () => {
    expect(source).toContain('if (command.action === "source_cards_snapshot")');
    expect(source).toContain('if (command.action === "jumpback_source_card")');
    expect(source).toContain("function sourceCardsSnapshot()");
    expect(source).toContain("async function jumpbackSourceCard(index: number)");
    expect(source).not.toContain("navia.jumpToSource");
  });

  it("binds the source to the current session record and never to a model answer", () => {
    expect(source).toContain("const sessionSource = useMemo(() => {");
    expect(source).toContain("const pageRef = currentSession?.pageRef;");
    expect(source).toContain("request: { sessionId: binding.sessionId, url: binding.sourceUrl }");
  });

  it("reads the authoritative binding for the request and for the result", () => {
    expect(source).toContain("const sourceReturnBindingRef = useRef<SourceReturnBinding | null>(null);");
    expect(source).toContain("readBinding: () => sourceReturnBindingRef.current");
    expect(source).toContain("const binding = sourceReturnBindingRef.current;");
    expect(source).toContain("executeSourceReturnRequest({");
  });

  it("has exactly ONE binding owner, the visible session commit", () => {
    // The binding is written once, by the visible session commit.
    expect(source.match(/sourceReturnBindingRef\.current = /g)?.length ?? 0).toBe(1);
    expect(source).toContain("const binding = resolveVisibleSessionBinding(currentSession);");
    expect(source).toContain("useLayoutEffect(() => {");
    // No other callback writes a binding of its own.
    expect(source).not.toContain("commitSourceReturnBinding");
    expect(source).not.toContain("commitSessionId");
  });

  it("lets the session callbacks update only the session state", () => {
    for (const [marker, endMarker] of [
      ["async function createNewSession(", "async function startNewSession"],
      ["async function hydrateSession(", "function applySessionPageRef"],
      ["async function refreshChatSessions(", "async function captureCurrentPage"]
    ] as const) {
      const body = bodyOf(marker, endMarker);
      expect(body).not.toContain("sourceReturnBindingRef");
      expect(body).not.toContain("syncSourceReturnBinding");
    }
  });
});
