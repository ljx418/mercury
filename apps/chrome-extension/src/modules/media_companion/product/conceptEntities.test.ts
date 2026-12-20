import { describe, expect, it } from "vitest";
import {
  applyEntityDrag,
  autoLayoutConceptEntities,
  buildConceptEntities,
  conceptEntityNeighborhood,
  conceptRelationLabel,
  isAmbiguousDistinctLabels,
  normalizeConceptLabel,
  searchConceptEntities,
  type ConceptEntityEdgeInput,
  type ConceptEntityNodeInput,
} from "./conceptEntities";

const node = (
  nodeId: string,
  label: string,
  kind: "concept" | "claim" = "concept",
  evidenceIds: string[] = [],
  seekMs: number | null = null,
): ConceptEntityNodeInput => ({ nodeId, label, kind, evidenceIds, seekMs });

const edge = (
  edgeId: string,
  sourceNodeId: string,
  targetNodeId: string,
  relation: string,
  evidenceIds: string[] = [],
): ConceptEntityEdgeInput => ({ edgeId, sourceNodeId, targetNodeId, relation, evidenceIds });

describe("the concept entity layer", () => {
  it("merges the SAME safe concept name and keeps every raw node id and evidence id", () => {
    const graph = buildConceptEntities({
      nodes: [
        node("n1", "洪江", "concept", ["e1"], 1000),
        node("n2", " 洪江 ", "concept", ["e2"], 5000),
        node("n3", "怀化", "concept", ["e3"], null),
      ],
      edges: [],
    });
    const merged = graph.entities.find((entity) => entity.label === "洪江");
    expect(merged).toBeTruthy();
    expect(merged!.nodeIds).toEqual(["n1", "n2"]);
    expect(merged!.evidenceIds).toEqual(["e1", "e2"]);
    expect(merged!.seekMsValues).toEqual([1000, 5000]);
    expect(merged!.merged).toBe(true);
    expect(merged!.kind).toBe("concept");
    // Nothing of the raw graph is lost.
    expect(graph.rawNodeCount).toBe(3);
    expect(graph.entityByNodeId).toEqual({ n1: "entity:n1", n2: "entity:n1", n3: "entity:n3" });
  });

  it("never merges CLAIMS, not even with an identical label", () => {
    const graph = buildConceptEntities({
      nodes: [node("c1", "同一个名字", "claim", ["e1"]), node("c2", "同一个名字", "claim", ["e2"])],
      edges: [],
    });
    expect(graph.entities).toHaveLength(2);
    expect(graph.entities.every((entity) => entity.nodeIds.length === 1)).toBe(true);
    expect(graph.entities.every((entity) => entity.merged === false)).toBe(true);
  });

  it("keeps 洪江市 and 洪江区 distinct and reports the ambiguity", () => {
    const graph = buildConceptEntities({
      nodes: [node("n1", "洪江市", "concept", ["e1"]), node("n2", "洪江区", "concept", ["e2"])],
      edges: [],
    });
    expect(graph.entities).toHaveLength(2);
    expect(graph.entities[0].ambiguousWith).toEqual(["洪江区"]);
    expect(graph.entities[1].ambiguousWith).toEqual(["洪江市"]);
    expect(isAmbiguousDistinctLabels("洪江市", "洪江区")).toBe(true);
    expect(isAmbiguousDistinctLabels("洪江市", "洪江")).toBe(true);
    expect(isAmbiguousDistinctLabels("洪江市", "洪江市")).toBe(false);
    expect(isAmbiguousDistinctLabels("人工智能", "人工智能技术")).toBe(false);
  });

  it("respects a CONFLICTING context: support and contradiction of the same node stay apart", () => {
    const graph = buildConceptEntities({
      nodes: [
        node("n1", "洪江", "concept", ["e1"]),
        node("n2", "洪江", "concept", ["e2"]),
        node("n3", "结论", "concept", ["e3"]),
      ],
      edges: [edge("x1", "n1", "n3", "supports"), edge("x2", "n2", "n3", "contradicts")],
    });
    expect(graph.entities).toHaveLength(3);
    expect(graph.entities.filter((entity) => entity.label === "洪江")).toHaveLength(2);
  });

  it("respects a CONFLICTING context: two same-named nodes related to EACH OTHER stay apart", () => {
    const graph = buildConceptEntities({
      nodes: [node("n1", "洪江", "concept", ["e1"]), node("n2", "洪江", "concept", ["e2"])],
      edges: [edge("x1", "n1", "n2", "supports")],
    });
    expect(graph.entities).toHaveLength(2);
    expect(graph.edges).toHaveLength(1);
    expect(graph.edges[0].selfLoop).toBe(false);
  });

  it("aggregates the DIRECTED edges and their evidence without losing an edge id", () => {
    const graph = buildConceptEntities({
      nodes: [
        node("n1", "洪江", "concept", ["e1"]),
        node("n2", "洪江", "concept", ["e2"]),
        node("n3", "怀化", "concept", ["e3"]),
      ],
      edges: [
        edge("x1", "n1", "n3", "supports", ["e1"]),
        edge("x2", "n2", "n3", "supports", ["e2"]),
        edge("x3", "n3", "n1", "supports", ["e3"]),
      ],
    });
    const merged = graph.entities.find((entity) => entity.label === "洪江")!;
    const target = graph.entities.find((entity) => entity.label === "怀化")!;
    expect(graph.edges).toHaveLength(2);
    const forward = graph.edges.find((item) => item.sourceEntityId === merged.entityId)!;
    expect(forward.targetEntityId).toBe(target.entityId);
    expect(forward.count).toBe(2);
    expect(forward.edgeIds).toEqual(["x1", "x2"]);
    expect(forward.evidenceIds).toEqual(["e1", "e2"]);
    // The opposite direction is a DIFFERENT aggregated edge.
    const backward = graph.edges.find((item) => item.sourceEntityId === target.entityId)!;
    expect(backward.targetEntityId).toBe(merged.entityId);
    expect(backward.count).toBe(1);
    expect(graph.rawEdgeCount).toBe(3);
    expect(merged.degree).toBe(3);
    expect(target.degree).toBe(3);
  });

  it("keeps a raw self edge as a self loop of its entity", () => {
    const graph = buildConceptEntities({
      nodes: [node("n1", "洪江", "concept", ["e1"])],
      edges: [edge("x1", "n1", "n1", "co_occurs_with", ["e1"])],
    });
    expect(graph.edges).toHaveLength(1);
    expect(graph.edges[0].selfLoop).toBe(true);
  });

  it("computes the focus neighbourhood of one entity", () => {
    const graph = buildConceptEntities({
      nodes: [
        node("n1", "洪江", "concept"),
        node("n2", "怀化", "concept"),
        node("n3", "长沙", "concept"),
      ],
      edges: [edge("x1", "n1", "n2", "supports"), edge("x2", "n2", "n3", "supports")],
    });
    const focus = conceptEntityNeighborhood(graph, "entity:n2");
    expect(focus.entityIds.sort()).toEqual(["entity:n1", "entity:n3"]);
    expect(focus.edgeIds.sort()).toEqual(["entityedge:x1", "entityedge:x2"]);
  });

  it("searches by name and returns everything for an empty query", () => {
    const graph = buildConceptEntities({
      nodes: [node("n1", "洪江市", "concept"), node("n2", "洪江区", "concept"), node("n3", "怀化", "concept")],
      edges: [],
    });
    expect(searchConceptEntities(graph, "")).toHaveLength(3);
    expect(searchConceptEntities(graph, "洪江")).toHaveLength(2);
    expect(searchConceptEntities(graph, "怀化")).toEqual(["entity:n3"]);
    expect(searchConceptEntities(graph, "不存在")).toEqual([]);
  });

  it("lays every RAW node id out and gives the members of an entity ONE position", () => {
    const graph = buildConceptEntities({
      nodes: [node("n1", "洪江", "concept"), node("n2", "洪江", "concept"), node("n3", "怀化", "concept")],
      edges: [],
    });
    const positions = autoLayoutConceptEntities(graph);
    expect(Object.keys(positions).sort()).toEqual(["n1", "n2", "n3"]);
    expect(positions.n1).toEqual(positions.n2);
    expect(positions.n3).not.toEqual(positions.n1);
    // The layout is deterministic.
    expect(autoLayoutConceptEntities(graph)).toEqual(positions);
  });

  it("translates EVERY member of an entity when the representative is dragged", () => {
    const graph = buildConceptEntities({
      nodes: [node("n1", "洪江", "concept"), node("n2", "洪江", "concept"), node("n3", "怀化", "concept")],
      edges: [],
    });
    const entity = graph.entities.find((item) => item.label === "洪江")!;
    const positions = {
      n1: { x: 100, y: 100 },
      n2: { x: 140, y: 180 },
      n3: { x: 900, y: 900 },
    };
    const next = applyEntityDrag(positions, entity, { x: 150, y: 80 });
    expect(next.n1).toEqual({ x: 150, y: 80 });
    expect(next.n2).toEqual({ x: 190, y: 160 });
    expect(next.n3).toEqual({ x: 900, y: 900 });
    // The input is never mutated and every raw id survives.
    expect(positions.n1).toEqual({ x: 100, y: 100 });
    expect(Object.keys(next).sort()).toEqual(["n1", "n2", "n3"]);
  });

  it.each([["MB", "Mb"], ["CO", "Co"], ["x²", "x2"], ["①", "1"]])(
    "matches %s and %s in search without merging their evidence",
    (left, right) => {
      const graph = buildConceptEntities({
        nodes: [node("n1", left, "concept", ["e1"]), node("n2", right, "concept", ["e2"])],
        edges: [],
      });
      expect(graph.entities.map(entity => entity.evidenceIds)).toEqual([["e1"], ["e2"]]);
      expect(searchConceptEntities(graph, left)).toEqual(["entity:n1", "entity:n2"]);
    },
  );

  it("normalizes spacing, compatibility forms and case for search", () => {
    expect(normalizeConceptLabel(" 洪江  ")).toBe(normalizeConceptLabel("洪江"));
    expect(normalizeConceptLabel("ＡＩ")).toBe(normalizeConceptLabel("ai"));
    expect(normalizeConceptLabel("洪江市")).not.toBe(normalizeConceptLabel("洪江区"));
    expect(conceptRelationLabel("supports")).toBe("支持");
    expect(conceptRelationLabel("unknown_relation")).toBe("unknown_relation");
  });

  it("keeps two same-named concepts apart when they play DIFFERENT roles towards the same node", () => {
    const graph = buildConceptEntities({
      nodes: [
        node("n1", "洪江", "concept", ["e1"]),
        node("n2", "洪江", "concept", ["e2"]),
        node("n3", "怀化", "concept", ["e3"]),
      ],
      edges: [edge("x1", "n1", "n3", "causes", ["e1"]), edge("x2", "n2", "n3", "qualifies", ["e2"])],
    });
    expect(graph.entities).toHaveLength(3);
    expect(graph.entities.filter((entity) => entity.label === "洪江")).toHaveLength(2);
    // Nothing is lost: both raw edges survive as two directed aggregated edges.
    expect(graph.rawEdgeCount).toBe(2);
    expect(graph.edges).toHaveLength(2);
  });

  it("compares parallel roles independently of order", () => {
    const graph = buildConceptEntities({
      nodes: [node("n1", "洪江", "concept", ["e1"]), node("n2", "洪江", "concept", ["e2"]), node("n3", "怀化", "concept", ["e3"])],
      edges: [edge("a", "n1", "n3", "causes", ["e1"]), edge("b", "n1", "n3", "precedes", ["e1"]),
        edge("c", "n2", "n3", "precedes", ["e2"]), edge("d", "n2", "n3", "causes", ["e2"])],
    });
    expect(graph.entities).toHaveLength(2);
    expect(graph.edges).toHaveLength(2);
  });

  it("still merges two same-named concepts that play the SAME role towards the same node", () => {
    const graph = buildConceptEntities({
      nodes: [
        node("n1", "洪江", "concept", ["e1"]),
        node("n2", "洪江", "concept", ["e2"]),
        node("n3", "怀化", "concept", ["e3"]),
      ],
      edges: [edge("x1", "n1", "n3", "causes", ["e1"]), edge("x2", "n2", "n3", "causes", ["e2"])],
    });
    expect(graph.entities).toHaveLength(2);
    expect(graph.edges).toHaveLength(1);
    expect(graph.edges[0].count).toBe(2);
    expect(graph.edges[0].evidenceIds).toEqual(["e1", "e2"]);
  });
});
