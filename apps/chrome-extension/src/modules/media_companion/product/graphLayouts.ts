/**
 * Deterministic, synchronous graph & mindmap layout algorithms (D6).
 *
 * Designed specifically for Navia V3 Media Companion:
 * - Zero async worker overhead, 100% deterministic output for identical graphs
 *   (compatible with CAS layout persistence & unit test invariants).
 * - Concept Graph modes:
 *     - "radial"  : Hub-centric radial/stress layout with collision resolution (default)
 *     - "layered" : Sugiyama-style topological left-to-right layering with
 *                   cycle handling and barycenter crossing minimization
 *     - "lanes"   : Concept entities on structured left lanes, Claims on right lane
 * - Mindmap Tree modes:
 *     - "mindmap-balanced" : XMind-style dual-side balanced variable-height tree (default)
 *     - "tree-right"       : Classic left-to-right variable-height flextree
 */

import type { MediaConceptPosition } from "../../../runtimeClient";
import type { ConceptEntity, ConceptEntityEdge, ConceptEntityGraph } from "./conceptEntities";

export type ConceptLayoutMode = "radial" | "layered" | "lanes";
export type MindmapLayoutMode = "mindmap-balanced" | "tree-right";

export type NodeBoxSize = { width: number; height: number };

const CONCEPT_NODE_WIDTH = 224;
const CLAIM_NODE_WIDTH = 248;

export function estimateEntityNodeSize(entity: Pick<ConceptEntity, "label" | "kind" | "merged" | "ambiguousWith">): NodeBoxSize {
  const width = entity.kind === "claim" ? CLAIM_NODE_WIDTH : CONCEPT_NODE_WIDTH;
  const charsPerLine = entity.kind === "claim" ? 15 : 13;
  // Count CJK characters as ~1.1 width, ASCII as ~0.55
  let visualUnits = 0;
  for (const ch of entity.label) {
    visualUnits += ch.charCodeAt(0) > 255 ? 1.05 : 0.55;
  }
  const lines = Math.max(1, Math.min(5, Math.ceil(visualUnits / charsPerLine)));
  const extraHeader = 26;
  const extraFooter = 24;
  const height = Math.max(82, extraHeader + lines * 20 + extraFooter);
  return { width, height };
}

export function estimateMindmapTextHeight(label: string, widthPx: number, lineHeightPx = 19, basePaddingPx = 28): number {
  const charsPerLine = Math.max(10, Math.floor((widthPx - 28) / 13.5));
  let visualUnits = 0;
  for (const ch of label) {
    visualUnits += ch.charCodeAt(0) > 255 ? 1.05 : 0.55;
  }
  const lines = Math.max(1, Math.min(6, Math.ceil(visualUnits / charsPerLine)));
  return Math.max(52, basePaddingPx + lines * lineHeightPx);
}

/** Deterministic pairwise AABB overlap resolution so no two entity nodes collide. */
function resolveCollisions(
  coords: Map<string, { x: number; y: number }>,
  sizes: Map<string, NodeBoxSize>,
  order: readonly string[],
  padX = 44,
  padY = 34,
  iterations = 18
): void {
  for (let iter = 0; iter < iterations; iter += 1) {
    let moved = false;
    for (let i = 0; i < order.length; i += 1) {
      const idA = order[i];
      const posA = coords.get(idA)!;
      const sizeA = sizes.get(idA)!;
      const cxA = posA.x + sizeA.width / 2;
      const cyA = posA.y + sizeA.height / 2;
      for (let j = i + 1; j < order.length; j += 1) {
        const idB = order[j];
        const posB = coords.get(idB)!;
        const sizeB = sizes.get(idB)!;
        const cxB = posB.x + sizeB.width / 2;
        const cyB = posB.y + sizeB.height / 2;

        const minDx = (sizeA.width + sizeB.width) / 2 + padX;
        const minDy = (sizeA.height + sizeB.height) / 2 + padY;
        const dx = cxB - cxA;
        const dy = cyB - cyA;
        const overlapX = minDx - Math.abs(dx);
        const overlapY = minDy - Math.abs(dy);

        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          if (overlapX < overlapY) {
            const sign = dx === 0 ? (i % 2 === 0 ? 1 : -1) : Math.sign(dx);
            const push = overlapX / 2 + 1;
            posA.x -= sign * push;
            posB.x += sign * push;
          } else {
            const sign = dy === 0 ? (j % 2 === 0 ? 1 : -1) : Math.sign(dy);
            const push = overlapY / 2 + 1;
            posA.y -= sign * push;
            posB.y += sign * push;
          }
        }
      }
    }
    if (!moved) break;
  }
}

function normalizeOrigin(coords: Map<string, { x: number; y: number }>, originX: number, originY: number): void {
  if (coords.size === 0) return;
  let minX = Infinity;
  let minY = Infinity;
  for (const pos of coords.values()) {
    if (pos.x < minX) minX = pos.x;
    if (pos.y < minY) minY = pos.y;
  }
  for (const pos of coords.values()) {
    pos.x = Math.round(pos.x - minX + originX);
    pos.y = Math.round(pos.y - minY + originY);
  }
}

function toRawNodePositions(
  graph: ConceptEntityGraph,
  entityCoords: Map<string, { x: number; y: number }>
): Record<string, MediaConceptPosition> {
  const positions: Record<string, MediaConceptPosition> = {};
  for (const entity of graph.entities) {
    const pos = entityCoords.get(entity.entityId) ?? { x: 0, y: 0 };
    for (const nodeId of entity.nodeIds) {
      positions[nodeId] = { x: pos.x, y: pos.y };
    }
  }
  return positions;
}

/**
 * Hub-Centric Radial / Stress Layout ("radial").
 *
 * Places the highest-degree hub entities near the center, arranges their
 * BFS-hop neighbors in balanced concentric ellipses, and resolves all AABB
 * overlaps deterministically.
 */
function layoutRadial(
  graph: ConceptEntityGraph,
  sizes: Map<string, NodeBoxSize>,
  originX: number,
  originY: number
): Map<string, { x: number; y: number }> {
  const coords = new Map<string, { x: number; y: number }>();
  const entities = graph.entities;
  if (entities.length === 0) return coords;

  if (entities.length === 1) {
    coords.set(entities[0].entityId, { x: originX, y: originY });
    return coords;
  }

  // Build undirected adjacency for BFS ring assignment
  const adj = new Map<string, string[]>();
  for (const e of entities) adj.set(e.entityId, []);
  for (const edge of graph.edges) {
    if (edge.selfLoop) continue;
    adj.get(edge.sourceEntityId)?.push(edge.targetEntityId);
    adj.get(edge.targetEntityId)?.push(edge.sourceEntityId);
  }

  // Rank entities by degree descending, then concepts before claims, then original order
  const indexMap = new Map(entities.map((e, i) => [e.entityId, i]));
  const ranked = entities.slice().sort((a, b) =>
    (b.degree - a.degree)
    || ((a.kind === "concept" ? 0 : 1) - (b.kind === "concept" ? 0 : 1))
    || ((indexMap.get(a.entityId) ?? 0) - (indexMap.get(b.entityId) ?? 0))
  );

  // Pick 1..2 central hubs when edges exist, otherwise place in clean radial ring
  const hasEdges = graph.edges.some((e) => !e.selfLoop);
  const hubCount = hasEdges ? (entities.length >= 6 && ranked[1].degree >= 2 ? 2 : 1) : 0;
  const hubs = ranked.slice(0, hubCount);
  const ring = new Map<string, number>();
  const queue: string[] = [];

  for (const hub of hubs) {
    ring.set(hub.entityId, 0);
    queue.push(hub.entityId);
  }

  while (queue.length > 0) {
    const current = queue.shift()!;
    const depth = ring.get(current)!;
    for (const neighbor of adj.get(current) ?? []) {
      if (!ring.has(neighbor)) {
        ring.set(neighbor, depth + 1);
        queue.push(neighbor);
      }
    }
  }

  // Unreached / disconnected components go to outer ring
  const maxConnectedRing = Math.max(0, ...ring.values());
  const outerRing = hasEdges ? maxConnectedRing + 1 : 1;
  for (const entity of ranked) {
    if (!ring.has(entity.entityId)) ring.set(entity.entityId, outerRing);
  }

  // Group entities by ring
  const rings = new Map<number, ConceptEntity[]>();
  for (const entity of ranked) {
    const r = ring.get(entity.entityId) ?? 1;
    const bucket = rings.get(r);
    if (bucket) bucket.push(entity);
    else rings.set(r, [entity]);
  }

  // Place ring 0 (hubs) at center
  const centerHubs = rings.get(0) ?? [];
  if (centerHubs.length === 1) {
    coords.set(centerHubs[0].entityId, { x: 0, y: 0 });
  } else if (centerHubs.length > 1) {
    const spacingY = 170;
    const startY = -((centerHubs.length - 1) * spacingY) / 2;
    centerHubs.forEach((hub, idx) => {
      coords.set(hub.entityId, { x: 0, y: startY + idx * spacingY });
    });
  }

  // Place outer rings in clean horizontal-favored ellipses (readable for wide Chinese cards)
  const sortedRingNumbers = [...rings.keys()].filter((r) => r > 0).sort((a, b) => a - b);
  for (const r of sortedRingNumbers) {
    const items = rings.get(r)!;
    // Order items by angle of their already-placed neighbors so edges stay short & uncrossed
    const withHintAngle = items.map((entity, idx) => {
      const placedNeighbors = (adj.get(entity.entityId) ?? [])
        .map((nid) => coords.get(nid))
        .filter((p): p is { x: number; y: number } => Boolean(p));
      let angle = (2 * Math.PI * idx) / items.length - Math.PI / 2;
      if (placedNeighbors.length > 0) {
        const avgX = placedNeighbors.reduce((sum, p) => sum + p.x, 0) / placedNeighbors.length;
        const avgY = placedNeighbors.reduce((sum, p) => sum + p.y, 0) / placedNeighbors.length;
        if (Math.hypot(avgX, avgY) > 1) angle = Math.atan2(avgY, avgX);
      }
      return { entity, angle, idx };
    });
    withHintAngle.sort((a, b) => a.angle - b.angle || a.idx - b.idx);

    const radiusX = 330 * r + Math.max(0, items.length - 6) * 26;
    const radiusY = 200 * r + Math.max(0, items.length - 6) * 22;
    const angleOffset = r % 2 === 1 ? -Math.PI / 2 : -Math.PI / 2 + Math.PI / Math.max(3, items.length);
    withHintAngle.forEach(({ entity }, i) => {
      const theta = angleOffset + (2 * Math.PI * i) / items.length;
      coords.set(entity.entityId, {
        x: Math.cos(theta) * radiusX,
        y: Math.sin(theta) * radiusY,
      });
    });
  }

  // Light deterministic spring attraction along edges so connected nodes pull closer
  const entityOrder = entities.map((e) => e.entityId);
  for (let step = 0; step < 8; step += 1) {
    for (const edge of graph.edges) {
      if (edge.selfLoop) continue;
      const a = coords.get(edge.sourceEntityId);
      const b = coords.get(edge.targetEntityId);
      if (!a || !b) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const ideal = 300;
      if (dist > ideal) {
        const pull = (dist - ideal) * 0.08;
        const ux = dx / dist;
        const uy = dy / dist;
        if (ring.get(edge.sourceEntityId) !== 0) { a.x += ux * pull; a.y += uy * pull; }
        if (ring.get(edge.targetEntityId) !== 0) { b.x -= ux * pull; b.y -= uy * pull; }
      }
    }
    resolveCollisions(coords, sizes, entityOrder, 48, 34, 4);
  }

  resolveCollisions(coords, sizes, entityOrder, 52, 36, 20);
  normalizeOrigin(coords, originX, originY);
  return coords;
}

/**
 * Sugiyama-style Layered Directed Graph Layout ("layered").
 *
 * Breaks cycles deterministically, assigns topological ranks left-to-right,
 * minimizes edge crossings via barycenter sweeps, and centers each layer.
 */
function layoutLayered(
  graph: ConceptEntityGraph,
  sizes: Map<string, NodeBoxSize>,
  originX: number,
  originY: number
): Map<string, { x: number; y: number }> {
  const coords = new Map<string, { x: number; y: number }>();
  const entities = graph.entities;
  if (entities.length === 0) return coords;

  const outMap = new Map<string, string[]>();
  const inMap = new Map<string, string[]>();
  for (const e of entities) {
    outMap.set(e.entityId, []);
    inMap.set(e.entityId, []);
  }

  // Break cycles via deterministic DFS order so longest-path ranking terminates
  const rawEdges: ConceptEntityEdge[] = graph.edges.filter((e) => !e.selfLoop);
  const visited = new Set<string>();
  const inStack = new Set<string>();
  const dagEdges: Array<{ source: string; target: string }> = [];

  const edgesBySource = new Map<string, ConceptEntityEdge[]>();
  for (const e of rawEdges) {
    const list = edgesBySource.get(e.sourceEntityId);
    if (list) list.push(e);
    else edgesBySource.set(e.sourceEntityId, [e]);
  }

  const dfs = (id: string) => {
    visited.add(id);
    inStack.add(id);
    for (const edge of edgesBySource.get(id) ?? []) {
      const target = edge.targetEntityId;
      if (!inStack.has(target)) {
        dagEdges.push({ source: id, target });
        if (!visited.has(target)) dfs(target);
      }
    }
    inStack.delete(id);
  };
  for (const e of entities) {
    if (!visited.has(e.entityId)) dfs(e.entityId);
  }

  for (const e of dagEdges) {
    outMap.get(e.source)?.push(e.target);
    inMap.get(e.target)?.push(e.source);
  }

  // Longest-path rank assignment via Kahn topological pass
  const inDegree = new Map<string, number>();
  const rank = new Map<string, number>();
  for (const e of entities) {
    inDegree.set(e.entityId, inMap.get(e.entityId)?.length ?? 0);
    rank.set(e.entityId, 0);
  }
  const queue: string[] = entities.filter((e) => (inDegree.get(e.entityId) ?? 0) === 0).map((e) => e.entityId);
  while (queue.length > 0) {
    const u = queue.shift()!;
    const ru = rank.get(u) ?? 0;
    for (const v of outMap.get(u) ?? []) {
      if ((rank.get(v) ?? 0) < ru + 1) rank.set(v, ru + 1);
      const nextDeg = (inDegree.get(v) ?? 1) - 1;
      inDegree.set(v, nextDeg);
      if (nextDeg === 0) queue.push(v);
    }
  }

  // Group into layers
  const maxRank = Math.max(0, ...rank.values());
  const layers: string[][] = Array.from({ length: maxRank + 1 }, () => []);
  for (const e of entities) {
    layers[rank.get(e.entityId) ?? 0].push(e.entityId);
  }

  // Barycenter crossing-minimization (2 forward + backward sweeps)
  for (let pass = 0; pass < 2; pass += 1) {
    for (let l = 1; l < layers.length; l += 1) {
      const prevOrder = new Map(layers[l - 1].map((id, idx) => [id, idx]));
      layers[l].sort((a, b) => {
        const score = (id: string) => {
          const parents = (inMap.get(id) ?? []).map((p) => prevOrder.get(p)).filter((v): v is number => v !== undefined);
          return parents.length ? parents.reduce((s, v) => s + v, 0) / parents.length : 1e6;
        };
        return score(a) - score(b);
      });
    }
    for (let l = layers.length - 2; l >= 0; l -= 1) {
      const nextOrder = new Map(layers[l + 1].map((id, idx) => [id, idx]));
      layers[l].sort((a, b) => {
        const score = (id: string) => {
          const kids = (outMap.get(id) ?? []).map((c) => nextOrder.get(c)).filter((v): v is number => v !== undefined);
          return kids.length ? kids.reduce((s, v) => s + v, 0) / kids.length : 1e6;
        };
        return score(a) - score(b);
      });
    }
  }

  // Assign coordinates per layer (vertically centered).
  // The gaps leave room for the relation label of an edge: a label is
  // ~16px tall plus its halo, so a stacked pair needs more than the
  // previous 44px to keep "A —关系→ B" readable without overlap.
  const colGap = 360;
  const rowGap = 56;
  const layerHeights = layers.map((layer) =>
    layer.reduce((sum, id) => sum + (sizes.get(id)?.height ?? 90), 0) + Math.max(0, layer.length - 1) * rowGap
  );
  const maxHeight = Math.max(0, ...layerHeights);

  layers.forEach((layer, colIndex) => {
    let cursorY = (maxHeight - layerHeights[colIndex]) / 2;
    const x = originX + colIndex * colGap;
    for (const id of layer) {
      const h = sizes.get(id)?.height ?? 90;
      coords.set(id, { x, y: Math.round(originY + cursorY) });
      cursorY += h + rowGap;
    }
  });

  normalizeOrigin(coords, originX, originY);
  return coords;
}

/**
 * Concept <-> Claim Swimlane Layout ("lanes").
 *
 * Groups Concept entities on structured left columns and places Claims in a
 * dedicated right lane vertically aligned to the centroid of their linked concepts.
 */
function layoutLanes(
  graph: ConceptEntityGraph,
  sizes: Map<string, NodeBoxSize>,
  originX: number,
  originY: number
): Map<string, { x: number; y: number }> {
  const concepts = graph.entities.filter((e) => e.kind === "concept");
  const claims = graph.entities.filter((e) => e.kind === "claim");

  // Layout concepts with layered algorithm first
  const conceptSubgraph: ConceptEntityGraph = {
    entities: concepts,
    entityByNodeId: graph.entityByNodeId,
    edges: graph.edges.filter((e) =>
      concepts.some((c) => c.entityId === e.sourceEntityId)
      && concepts.some((c) => c.entityId === e.targetEntityId)
    ),
    rawNodeCount: concepts.length,
    rawEdgeCount: 0,
  };
  const coords = layoutLayered(conceptSubgraph, sizes, originX, originY);

  let maxConceptRight = originX;
  for (const c of concepts) {
    const pos = coords.get(c.entityId);
    const sz = sizes.get(c.entityId) ?? { width: CONCEPT_NODE_WIDTH, height: 90 };
    if (pos) maxConceptRight = Math.max(maxConceptRight, pos.x + sz.width);
  }

  const claimX = concepts.length > 0 ? maxConceptRight + 130 : originX;
  const claimIdeal = claims.map((claim, idx) => {
    const connectedYs: number[] = [];
    for (const edge of graph.edges) {
      if (edge.sourceEntityId === claim.entityId && coords.has(edge.targetEntityId)) {
        connectedYs.push(coords.get(edge.targetEntityId)!.y);
      } else if (edge.targetEntityId === claim.entityId && coords.has(edge.sourceEntityId)) {
        connectedYs.push(coords.get(edge.sourceEntityId)!.y);
      }
    }
    const targetY = connectedYs.length
      ? connectedYs.reduce((s, v) => s + v, 0) / connectedYs.length
      : originY + idx * 140;
    return { claim, targetY, idx };
  });
  claimIdeal.sort((a, b) => a.targetY - b.targetY || a.idx - b.idx);

  let cursorY = originY;
  for (const { claim, targetY } of claimIdeal) {
    const h = sizes.get(claim.entityId)?.height ?? 96;
    const y = Math.max(cursorY, targetY);
    coords.set(claim.entityId, { x: Math.round(claimX), y: Math.round(y) });
    cursorY = y + h + 42;
  }

  normalizeOrigin(coords, originX, originY);
  return coords;
}

export function layoutConceptEntities(
  graph: ConceptEntityGraph,
  mode: ConceptLayoutMode = "radial",
  originX = 0,
  originY = 0
): Record<string, MediaConceptPosition> {
  const sizes = new Map<string, NodeBoxSize>();
  for (const entity of graph.entities) {
    sizes.set(entity.entityId, estimateEntityNodeSize(entity));
  }
  const coords = mode === "layered"
    ? layoutLayered(graph, sizes, originX, originY)
    : mode === "lanes"
      ? layoutLanes(graph, sizes, originX, originY)
      : layoutRadial(graph, sizes, originX, originY);
  return toRawNodePositions(graph, coords);
}

/**
 * Smart floating handle direction between two positioned nodes.
 * Picks horizontal (right -> left / left -> right) when mostly horizontal,
 * and vertical (bottom -> top / top -> bottom) when mostly vertical.
 */
export function smartEdgeSides(
  sourcePos: MediaConceptPosition,
  targetPos: MediaConceptPosition,
  sourceSize: NodeBoxSize,
  targetSize: NodeBoxSize
): { sourceSide: "top" | "right" | "bottom" | "left"; targetSide: "top" | "right" | "bottom" | "left" } {
  const scx = sourcePos.x + sourceSize.width / 2;
  const scy = sourcePos.y + sourceSize.height / 2;
  const tcx = targetPos.x + targetSize.width / 2;
  const tcy = targetPos.y + targetSize.height / 2;
  const dx = tcx - scx;
  const dy = tcy - scy;
  if (Math.abs(dx) >= Math.abs(dy) * 0.72) {
    return dx >= 0
      ? { sourceSide: "right", targetSide: "left" }
      : { sourceSide: "left", targetSide: "right" };
  }
  return dy >= 0
    ? { sourceSide: "bottom", targetSide: "top" }
    : { sourceSide: "top", targetSide: "bottom" };
}
