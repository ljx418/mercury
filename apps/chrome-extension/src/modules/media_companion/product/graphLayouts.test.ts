import { describe, expect, it } from "vitest";
import { buildConceptEntities, autoLayoutConceptEntities } from "./conceptEntities";
import { estimateEntityNodeSize, layoutConceptEntities, smartEdgeSides } from "./graphLayouts";

describe("graphLayouts (V3-UX-002 D6)", () => {
  const sample = buildConceptEntities({
    nodes: [
      { nodeId: "n1", label: "怀化市", kind: "concept", evidenceIds: ["e1"], seekMs: 1000 },
      { nodeId: "n2", label: "洪江市", kind: "concept", evidenceIds: ["e2"], seekMs: 2000 },
      { nodeId: "n3", label: "洪江区", kind: "concept", evidenceIds: ["e3"], seekMs: 3000 },
      { nodeId: "n4", label: "洪江古商城", kind: "concept", evidenceIds: ["e4"], seekMs: 4000 },
      { nodeId: "n5", label: "两地平级独立管理", kind: "claim", evidenceIds: ["e5"], seekMs: 5000 },
    ],
    edges: [
      { edgeId: "x1", sourceNodeId: "n1", targetNodeId: "n2", relation: "specializes", evidenceIds: ["e1"] },
      { edgeId: "x2", sourceNodeId: "n1", targetNodeId: "n3", relation: "specializes", evidenceIds: ["e1"] },
      { edgeId: "x3", sourceNodeId: "n2", targetNodeId: "n3", relation: "contradicts", evidenceIds: ["e2"] },
      { edgeId: "x4", sourceNodeId: "n3", targetNodeId: "n2", relation: "contradicts", evidenceIds: ["e3"] },
      { edgeId: "x5", sourceNodeId: "n3", targetNodeId: "n4", relation: "specializes", evidenceIds: ["e4"] },
      { edgeId: "x6", sourceNodeId: "n2", targetNodeId: "n5", relation: "supports", evidenceIds: ["e5"] },
      { edgeId: "x7", sourceNodeId: "n3", targetNodeId: "n5", relation: "supports", evidenceIds: ["e5"] },
    ],
  });

  it.each(["radial", "layered", "lanes"] as const)(
    "produces deterministic, collision-free positions for %s mode covering all raw node ids",
    (mode) => {
      const first = layoutConceptEntities(sample, mode);
      const second = layoutConceptEntities(sample, mode);
      expect(first).toEqual(second);
      expect(Object.keys(first).sort()).toEqual(["n1", "n2", "n3", "n4", "n5"]);

      // Verify no two distinct entities overlap their bounding boxes
      const boxes = sample.entities.map((entity) => {
        const pos = first[entity.nodeIds[0]];
        const sz = estimateEntityNodeSize(entity);
        return { id: entity.entityId, x1: pos.x, y1: pos.y, x2: pos.x + sz.width, y2: pos.y + sz.height };
      });
      for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
          const a = boxes[i];
          const b = boxes[j];
          const overlaps = a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
          expect(overlaps, `${mode}: ${a.id} overlaps ${b.id}`).toBe(false);
        }
      }
    }
  );

  it("places claims to the right of concepts in lanes mode", () => {
    const pos = autoLayoutConceptEntities(sample, { mode: "lanes" });
    const maxConceptX = Math.max(pos.n1.x, pos.n2.x, pos.n3.x, pos.n4.x);
    expect(pos.n5.x).toBeGreaterThan(maxConceptX);
  });

  it("picks horizontal sides for horizontally separated nodes and vertical sides for stacked nodes", () => {
    const box = { width: 220, height: 86 };
    expect(smartEdgeSides({ x: 0, y: 0 }, { x: 350, y: 20 }, box, box)).toEqual({ sourceSide: "right", targetSide: "left" });
    expect(smartEdgeSides({ x: 350, y: 20 }, { x: 0, y: 0 }, box, box)).toEqual({ sourceSide: "left", targetSide: "right" });
    expect(smartEdgeSides({ x: 0, y: 0 }, { x: 20, y: 260 }, box, box)).toEqual({ sourceSide: "bottom", targetSide: "top" });
    expect(smartEdgeSides({ x: 20, y: 260 }, { x: 0, y: 0 }, box, box)).toEqual({ sourceSide: "top", targetSide: "bottom" });
  });

  it("keeps vertical room for the relation label between stacked entities in layered mode", () => {
    const pos = layoutConceptEntities(sample, "layered");
    const byColumn = new Map<number, { id: string; y: number; h: number }[]>();
    for (const entity of sample.entities) {
      const p = pos[entity.nodeIds[0]];
      const size = estimateEntityNodeSize(entity);
      const list = byColumn.get(p.x) ?? [];
      list.push({ id: entity.entityId, y: p.y, h: size.height });
      byColumn.set(p.x, list);
    }
    for (const column of byColumn.values()) {
      column.sort((a, b) => a.y - b.y);
      for (let i = 1; i < column.length; i += 1) {
        const gap = column[i].y - (column[i - 1].y + column[i - 1].h);
        expect(gap).toBeGreaterThanOrEqual(54);
      }
    }
  });
});
