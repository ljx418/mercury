/**
 * UX4/UX5 — the CONCEPT ENTITY layer of the concept graph.
 *
 * The RAW graph of the Runtime stays the single source of truth: this
 * module never drops, rewrites or invents a node, an edge, a relation
 * or an evidence id.  It only builds a VIEW over the raw graph:
 *
 *   - the SAME kind of concept name that is SAFE to merge becomes ONE
 *     entity that keeps every raw node id, every raw evidence id and
 *     every raw seek target of its members;
 *   - a CLAIM is never merged, not even with an identical label: a
 *     claim is one statement of the graph;
 *   - an AMBIGUOUS name stays distinct: 洪江市 and 洪江区 are two
 *     different places and are never folded into one entity;
 *   - a CONFLICTING CONTEXT blocks the merge: two same-named concepts
 *     that are related to each other, or that support and contradict
 *     the same third node, stay two entities.
 *
 * Everything here is pure and deterministic: the same graph always
 * produces the same entity ids, the same order and the same layout.
 * The component owns every seek, every evidence link and every save.
 */

import type { MediaConceptEdge, MediaConceptNode, MediaConceptPosition } from "../../../runtimeClient";
import { layoutConceptEntities, type ConceptLayoutMode } from "./graphLayouts";

export type ConceptEntityKind = "concept" | "claim";

/** The part of a raw node the entity layer reads. */
export type ConceptEntityNodeInput = Pick<MediaConceptNode, "nodeId" | "label" | "kind" | "evidenceIds" | "seekMs">;

/** The part of a raw edge the entity layer reads. */
export type ConceptEntityEdgeInput = Pick<MediaConceptEdge, "edgeId" | "sourceNodeId" | "targetNodeId" | "relation" | "evidenceIds">;

export type ConceptEntityInput = {
  nodes: readonly ConceptEntityNodeInput[];
  edges: readonly ConceptEntityEdgeInput[];
};

/** ONE entity: the view of one or more raw nodes of the SAME kind. */
export type ConceptEntity = {
  /** Stable id, derived from the FIRST raw member in graph order. */
  entityId: string;
  /** The label of the representative (the first raw member). */
  label: string;
  kind: ConceptEntityKind;
  /** Every raw node id of the entity, in graph order.  Never empty. */
  nodeIds: string[];
  /** Every DISTINCT raw label of the members, in graph order. */
  variantLabels: string[];
  /** The union of the evidence ids of the members, in graph order. */
  evidenceIds: string[];
  /** Every distinct, valid raw seek target of the members, in order. */
  seekMsValues: number[];
  /** The number of raw edges that touch one of the members. */
  degree: number;
  /** True when more than one raw node was merged. */
  merged: boolean;
  /** Labels of OTHER nodes that are an ambiguous variant of this name. */
  ambiguousWith: string[];
};

/** ONE aggregated edge between two entities.  The direction is kept. */
export type ConceptEntityEdge = {
  entityEdgeId: string;
  sourceEntityId: string;
  targetEntityId: string;
  relation: string;
  /** Every raw edge id that was aggregated into this edge. */
  edgeIds: string[];
  /** The union of the evidence ids of those raw edges. */
  evidenceIds: string[];
  /** The number of raw edges behind this aggregated edge. */
  count: number;
  /** True when both ends collapsed into the SAME entity. */
  selfLoop: boolean;
};

export type ConceptEntityGraph = {
  entities: ConceptEntity[];
  /** raw node id → entity id */
  entityByNodeId: Record<string, string>;
  edges: ConceptEntityEdge[];
  rawNodeCount: number;
  rawEdgeCount: number;
};

/** The neighbourhood of ONE entity: the focus/highlight set. */
export type ConceptEntityNeighborhood = {
  entityIds: string[];
  edgeIds: string[];
};

export type ConceptEntityLayoutOptions = {
  mode?: ConceptLayoutMode;
  columns?: number;
  columnGap?: number;
  rowGap?: number;
  originX?: number;
  originY?: number;
};

// Search can fold compatible glyphs and case; identity cannot (MB vs Mb, x² vs x2).
export function normalizeConceptLabel(label: string): string {
  return String(label ?? "")
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function conceptIdentity(label: string): string {
  return label.trim().replace(/\s+/g, " ");
}

/**
 * The tails that make two names DIFFERENT places or DIFFERENT things.
 *
 * 洪江市 and 洪江区 share the base 洪江 and differ by a tail of this
 * set, so they are ambiguous and never merged.  The same holds for
 * 洪江市 and 洪江.
 */
const DISTINGUISHING_TAILS = new Set([
  "市", "区", "县", "省", "州", "旗", "盟", "镇", "乡", "村", "街道", "新区", "高新区", "开发区",
  "自贸区", "保税区", "工业区", "园区", "片区", "大学", "学院", "学校", "公司", "集团", "银行",
  "医院", "站", "港", "岛", "山", "河", "湖", "江", "路", "街", "一期", "二期", "三期",
]);

/**
 * True when two labels are an AMBIGUOUS pair: they share a base and
 * differ only by a short distinguishing tail (洪江市 / 洪江区).
 *
 * Such a pair is never merged, even when a future normalization would
 * consider them equal.
 */
export function isAmbiguousDistinctLabels(left: string, right: string): boolean {
  const a = conceptIdentity(left);
  const b = conceptIdentity(right);
  if (a === b) return false;
  if (!a || !b) return true;
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared += 1;
  if (shared < 1) return false;
  const tailA = a.slice(shared);
  const tailB = b.slice(shared);
  if (tailA.length > 4 || tailB.length > 4) return false;
  const tailLike = (tail: string) => tail.length === 0
    || DISTINGUISHING_TAILS.has(tail)
    || /^[A-Za-z0-9]{1,4}$/.test(tail);
  return tailLike(tailA) && tailLike(tailB);
}

type NodeLink = { otherNodeId: string; relation: string; direction: "out" | "in" };
type Adjacency = Map<string, NodeLink[]>;
type NodeContext = { nodeId: string; kind: ConceptEntityKind; label: string; normalized: string };

/** The polarity of the relations that can CONTRADICT each other. */
const RELATION_POLARITY: Record<string, number> = { supports: 1, contradicts: -1 };

function buildAdjacency(edges: readonly ConceptEntityEdgeInput[]): Adjacency {
  const adjacency: Adjacency = new Map();
  const push = (nodeId: string, link: NodeLink) => {
    const links = adjacency.get(nodeId);
    if (links) links.push(link);
    else adjacency.set(nodeId, [link]);
  };
  for (const edge of edges) {
    push(edge.sourceNodeId, { otherNodeId: edge.targetNodeId, relation: edge.relation, direction: "out" });
    push(edge.targetNodeId, { otherNodeId: edge.sourceNodeId, relation: edge.relation, direction: "in" });
  }
  return adjacency;
}

/**
 * True when merging two nodes would HIDE a real relation.
 *
 * Two cases block the merge:
 *   1. the two nodes are related to EACH OTHER — the relation would
 *      collapse into a self loop of one entity;
 *   2. the two nodes say OPPOSITE things about the SAME third node in
 *      the same direction (one supports it, the other contradicts it).
 */
export function conceptContextConflicts(left: NodeContext, right: NodeContext, adjacency: Adjacency): boolean {
  const linksLeft = adjacency.get(left.nodeId) ?? [];
  const linksRight = adjacency.get(right.nodeId) ?? [];
  if (linksLeft.some((link) => link.otherNodeId === right.nodeId)) return true;
  if (linksRight.some((link) => link.otherNodeId === left.nodeId)) return true;
  for (const linkLeft of linksLeft) {
    if (linkLeft.otherNodeId === left.nodeId || linkLeft.otherNodeId === right.nodeId) continue;
    const polarityLeft = RELATION_POLARITY[linkLeft.relation];
    if (polarityLeft === undefined) continue;
    for (const linkRight of linksRight) {
      if (linkRight.otherNodeId !== linkLeft.otherNodeId) continue;
      if (linkRight.direction !== linkLeft.direction) continue;
      const polarityRight = RELATION_POLARITY[linkRight.relation];
      if (polarityRight === undefined) continue;
      if (polarityRight !== polarityLeft) return true;
    }
  }

  // Compare roles as sets: parallel relations can describe the same entity.
  const roles = (links: typeof linksLeft) => {
    const groups = new Map<string, Set<string>>();
    for (const link of links) {
      const key = link.direction + ":" + link.otherNodeId;
      const group = groups.get(key) ?? new Set<string>();
      group.add(link.relation);
      groups.set(key, group);
    }
    return groups;
  };
  const rightRoles = roles(linksRight);
  for (const [key, group] of roles(linksLeft)) {
    const other = rightRoles.get(key);
    if (other && (group.size !== other.size || [...group].some(role => !other.has(role)))) return true;
  }
  return false;
}

/**
 * True when two raw nodes may be merged into ONE entity.
 *
 * Only concepts of the SAME safe name merge.  A claim never merges.
 */
export function canMergeConceptNodes(left: NodeContext, right: NodeContext, adjacency: Adjacency): boolean {
  if (left.nodeId === right.nodeId) return false;
  if (left.kind !== "concept" || right.kind !== "concept") return false;
  if (!left.normalized || left.normalized !== right.normalized) return false;
  if (conceptIdentity(left.label) !== conceptIdentity(right.label)) return false;
  if (isAmbiguousDistinctLabels(left.label, right.label)) return false;
  return !conceptContextConflicts(left, right, adjacency);
}

function uniqueInOrder(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (typeof value !== "string" || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

/**
 * The ENTITY VIEW of the raw graph.
 *
 * The raw nodes and the raw edges are only READ: every raw node id and
 * every raw edge id of the graph is reachable through exactly one
 * entity or one aggregated edge.
 */
export function buildConceptEntities(input: ConceptEntityInput): ConceptEntityGraph {
  const nodes = input?.nodes ?? [];
  const edges = input?.edges ?? [];
  const adjacency = buildAdjacency(edges);
  const contexts: NodeContext[] = nodes.map((node) => ({
    nodeId: node.nodeId,
    kind: node.kind,
    label: node.label,
    normalized: conceptIdentity(node.label),
  }));

  // Greedy, order stable clustering: a node joins the FIRST cluster
  // whose every member accepts it, otherwise it opens a new one.
  const clusters: NodeContext[][] = [];
  for (const context of contexts) {
    const target = clusters.find((cluster) => cluster.every((member) => canMergeConceptNodes(context, member, adjacency)));
    if (target) target.push(context);
    else clusters.push([context]);
  }

  const entityByNodeId: Record<string, string> = {};
  const entities: ConceptEntity[] = clusters.map((cluster) => {
    const entityId = `entity:${cluster[0].nodeId}`;
    const members = cluster.map((member) => nodes.find((node) => node.nodeId === member.nodeId)!);
    for (const member of cluster) entityByNodeId[member.nodeId] = entityId;
    return {
      entityId,
      label: cluster[0].label,
      kind: cluster[0].kind,
      nodeIds: cluster.map((member) => member.nodeId),
      variantLabels: uniqueInOrder(members.map((node) => node.label)),
      evidenceIds: uniqueInOrder(members.flatMap((node) => node.evidenceIds ?? [])),
      seekMsValues: Array.from(new Set(members
        .map((node) => node.seekMs)
        .filter((value): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0))),
      degree: 0,
      merged: cluster.length > 1,
      ambiguousWith: [],
    };
  });

  // The aggregated edges keep the DIRECTION of the raw edges.
  const groups = new Map<string, ConceptEntityEdge>();
  for (const edge of edges) {
    const sourceEntityId = entityByNodeId[edge.sourceNodeId];
    const targetEntityId = entityByNodeId[edge.targetNodeId];
    // An edge of an unknown node has no entity: the raw list of the
    // surface still shows it.
    if (!sourceEntityId || !targetEntityId) continue;
    const key = `${sourceEntityId}\u0000${edge.relation}\u0000${targetEntityId}`;
    const existing = groups.get(key);
    if (existing) {
      existing.edgeIds.push(edge.edgeId);
      existing.evidenceIds = uniqueInOrder([...existing.evidenceIds, ...(edge.evidenceIds ?? [])]);
      existing.count += 1;
      continue;
    }
    groups.set(key, {
      entityEdgeId: `entityedge:${edge.edgeId}`,
      sourceEntityId,
      targetEntityId,
      relation: edge.relation,
      edgeIds: [edge.edgeId],
      evidenceIds: uniqueInOrder(edge.evidenceIds ?? []),
      count: 1,
      selfLoop: sourceEntityId === targetEntityId,
    });
  }
  const entityEdges = [...groups.values()];

  // The degree counts the raw edges that touch the entity.
  const byId = new Map(entities.map((entity) => [entity.entityId, entity]));
  for (const edge of edges) {
    const source = byId.get(entityByNodeId[edge.sourceNodeId]);
    const target = byId.get(entityByNodeId[edge.targetNodeId]);
    if (source) source.degree += 1;
    if (target && target !== source) target.degree += 1;
  }

  // The ambiguous neighbours of a name are REPORTED, never merged.
  for (const entity of entities) {
    const ambiguous: string[] = [];
    for (const other of entities) {
      if (other.entityId === entity.entityId) continue;
      if (other.variantLabels.some((label) => isAmbiguousDistinctLabels(entity.label, label))) {
        ambiguous.push(other.label);
      }
    }
    entity.ambiguousWith = uniqueInOrder(ambiguous);
  }

  return { entities, entityByNodeId, edges: entityEdges, rawNodeCount: nodes.length, rawEdgeCount: edges.length };
}

/** The focus set of ONE entity: its neighbours and its incident edges. */
export function conceptEntityNeighborhood(graph: ConceptEntityGraph, entityId: string): ConceptEntityNeighborhood {
  const entityIds: string[] = [];
  const edgeIds: string[] = [];
  for (const edge of graph.edges) {
    if (edge.sourceEntityId !== entityId && edge.targetEntityId !== entityId) continue;
    edgeIds.push(edge.entityEdgeId);
    if (edge.sourceEntityId !== entityId && !entityIds.includes(edge.sourceEntityId)) entityIds.push(edge.sourceEntityId);
    if (edge.targetEntityId !== entityId && !entityIds.includes(edge.targetEntityId)) entityIds.push(edge.targetEntityId);
  }
  return { entityIds, edgeIds };
}

/**
 * The entity ids whose name matches the query.
 *
 * An empty query matches EVERY entity: the surface shows the whole
 * graph again.  The match is a plain normalized substring: it never
 * merges and never hides an entity.
 */
export function searchConceptEntities(graph: ConceptEntityGraph, query: string): string[] {
  const normalized = normalizeConceptLabel(query);
  if (!normalized) return graph.entities.map((entity) => entity.entityId);
  return graph.entities
    .filter((entity) => entity.variantLabels.some((label) => normalizeConceptLabel(label).includes(normalized)))
    .map((entity) => entity.entityId);
}

/**
 * The DETERMINISTIC first layout of a graph without a saved layout.
 *
 * Every RAW node id gets a position and the members of one entity
 * share the position of their entity, so a drag of the entity moves
 * every member together.
 */
export function autoLayoutConceptEntities(
  graph: ConceptEntityGraph,
  options: ConceptEntityLayoutOptions = {},
): Record<string, MediaConceptPosition> {
  const mode: ConceptLayoutMode = options.mode ?? "radial";
  const originX = options.originX ?? 0;
  const originY = options.originY ?? 0;
  return layoutConceptEntities(graph, mode, originX, originY);
}

/** The position of the REPRESENTATIVE of an entity, when it is known. */
export function entityRepresentativePosition(
  positions: Record<string, MediaConceptPosition>,
  entity: ConceptEntity,
): MediaConceptPosition | null {
  const position = positions[entity.nodeIds[0]];
  return position ? { x: position.x, y: position.y } : null;
}

/**
 * The positions after the user dragged the REPRESENTATIVE of an entity.
 *
 * Every member is TRANSLATED by the same delta, so the relative offset
 * a member already had in the saved layout is preserved.  The result
 * keeps every raw node id of the input.
 */
export function applyEntityDrag(
  positions: Record<string, MediaConceptPosition>,
  entity: ConceptEntity,
  nextPosition: MediaConceptPosition,
): Record<string, MediaConceptPosition> {
  const next: Record<string, MediaConceptPosition> = { ...positions };
  const current = positions[entity.nodeIds[0]];
  if (!current) {
    for (const nodeId of entity.nodeIds) next[nodeId] = { x: nextPosition.x, y: nextPosition.y };
    return next;
  }
  const deltaX = nextPosition.x - current.x;
  const deltaY = nextPosition.y - current.y;
  for (const nodeId of entity.nodeIds) {
    const position = positions[nodeId];
    next[nodeId] = position
      ? { x: position.x + deltaX, y: position.y + deltaY }
      : { x: nextPosition.x, y: nextPosition.y };
  }
  return next;
}

const RELATION_LABELS: Record<string, string> = {
  supports: "支持",
  contradicts: "冲突",
  causes: "导致",
  precedes: "先于",
  co_occurs_with: "共现",
  generalizes: "概括",
  specializes: "细化",
  qualifies: "限定",
};

/** The visible label of ONE relation. */
export function conceptRelationLabel(relation: string): string {
  return RELATION_LABELS[relation] ?? relation;
}

/** The visible label of ONE node kind. */
export function conceptKindLabel(kind: ConceptEntityKind): string {
  return kind === "claim" ? "论断" : "概念";
}

const EVIDENCE_KIND_LABELS: Record<string, string> = {
  transcript: "语音转写",
  frame: "画面",
  ocr_block: "画面文字",
  vision_caption: "画面理解",
  chapter: "章节",
  quote: "引述",
};

/** The visible label of ONE evidence kind. */
export function conceptEvidenceKindLabel(kind: string): string {
  return EVIDENCE_KIND_LABELS[kind] ?? "媒体证据";
}
