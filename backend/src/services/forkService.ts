/**
 * Fork service — clone a shared world or playthrough into another user's account.
 *
 * There is no shared-play: a fork produces an independent copy the new owner can
 * play. Forking a playthrough forks its world first (the MapNode tree + templates),
 * then copies the playthrough and its narrative children, remapping every cross-
 * reference (map nodes, chapters, characters) to the new ids.
 */

import mongoose from 'mongoose';
import { World } from '../models/World';
import { Playthrough } from '../models/Playthrough';
import { Arc } from '../models/Arc';
import { Chapter } from '../models/Chapter';
import { Character } from '../models/Character';
import { Item } from '../models/Item';
import { SpecialItem } from '../models/SpecialItem';
import { MapNode } from '../models/MapNode';
import { Organization } from '../models/Organization';
import { Relationship } from '../models/Relationship';
import { SpecialItemTemplate } from '../models/SpecialItemTemplate';
import { AppError } from '../utils/AppError';

const FORK_SUFFIX = ' (Fork)';

type LooseDoc = Record<string, unknown>;

/** A deliberately loose view of a Mongoose model so generic cloning type-checks. */
interface LooseModel {
  find(filter: LooseDoc): { lean(): Promise<unknown> };
  findOne(filter: LooseDoc): { lean(): Promise<unknown> };
  insertMany(docs: LooseDoc[]): Promise<unknown>;
  create(doc: LooseDoc): Promise<{ _id: mongoose.Types.ObjectId }>;
  updateOne(filter: LooseDoc, update: LooseDoc): Promise<unknown>;
}
function loose(model: unknown): LooseModel {
  return model as unknown as LooseModel;
}
async function leanAll(model: unknown, filter: LooseDoc): Promise<LooseDoc[]> {
  return (await loose(model).find(filter).lean()) as LooseDoc[];
}
async function leanOne(model: unknown, filter: LooseDoc): Promise<LooseDoc | null> {
  return (await loose(model).findOne(filter).lean()) as LooseDoc | null;
}

/** Strip Mongoose internals so a lean doc can be re-inserted. */
function strip(doc: LooseDoc): LooseDoc {
  const { _id, __v, ...rest } = doc;
  void _id;
  void __v;
  return rest;
}

export interface ForkedWorld {
  worldId: mongoose.Types.ObjectId;
  /** Source MapNode id → forked MapNode id (world-level nodes). */
  nodeIdMap: Map<string, mongoose.Types.ObjectId>;
}

/** Copy a world (templates + MapNode tree + special item templates) for `userId`. */
export async function forkWorld(
  sourceWorldId: string,
  userId: string,
  nameSuffix = FORK_SUFFIX,
): Promise<ForkedWorld> {
  const source = await leanOne(World, { _id: sourceWorldId });
  if (!source) throw new AppError('World not found', 404);

  const world = await loose(World).create({
    name: `${String(source.name)}${nameSuffix}`,
    description: source.description,
    genre: source.genre,
    userId,
    imageUrl: source.imageUrl,
    visibility: 'private',
    mapScale: source.mapScale,
    totalArea: source.totalArea,
    areaUnit: source.areaUnit,
    resourceTemplates: source.resourceTemplates ?? [],
    locationResourceTemplates: source.locationResourceTemplates ?? [],
    organizationTemplates: source.organizationTemplates ?? [],
  });
  const newWorldId = world._id;

  // Special item templates (world-scoped).
  const sit = await leanAll(SpecialItemTemplate, { worldId: sourceWorldId });
  if (sit.length > 0) {
    await loose(SpecialItemTemplate).insertMany(sit.map((t) => ({ ...strip(t), worldId: newWorldId })));
  }

  // Map tree (world-level nodes: playthroughId null).
  const nodeIdMap = new Map<string, mongoose.Types.ObjectId>();
  const nodes = await leanAll(MapNode, { worldId: sourceWorldId, playthroughId: null });
  for (const n of nodes) nodeIdMap.set(String(n._id), new mongoose.Types.ObjectId());
  if (nodes.length > 0) {
    await loose(MapNode).insertMany(
      nodes.map((n) => ({
        ...strip(n),
        _id: nodeIdMap.get(String(n._id)),
        worldId: newWorldId,
        parentId: n.parentId ? nodeIdMap.get(String(n.parentId)) ?? null : null,
        neighbors: ((n.neighbors as mongoose.Types.ObjectId[] | undefined) ?? [])
          .map((id) => nodeIdMap.get(String(id)))
          .filter((v): v is mongoose.Types.ObjectId => Boolean(v)),
        connectedNodeIds: ((n.connectedNodeIds as mongoose.Types.ObjectId[] | undefined) ?? [])
          .map((id) => nodeIdMap.get(String(id)))
          .filter((v): v is mongoose.Types.ObjectId => Boolean(v)),
      })),
    );
  }

  return { worldId: newWorldId, nodeIdMap };
}

export interface ForkedPlaythrough {
  worldId: mongoose.Types.ObjectId;
  playthroughId: mongoose.Types.ObjectId;
}

/** Fork a playthrough (and a fresh copy of its world) for `userId`. */
export async function forkPlaythrough(
  sourcePlaythroughId: string,
  userId: string,
): Promise<ForkedPlaythrough> {
  const source = await leanOne(Playthrough, { _id: sourcePlaythroughId });
  if (!source) throw new AppError('Playthrough not found', 404);

  const { worldId: newWorldId, nodeIdMap } = await forkWorld(String(source.worldId), userId);

  const playthrough = await loose(Playthrough).create({
    name: `${String(source.name)}${FORK_SUFFIX}`,
    worldId: newWorldId,
    userId,
    status: 'active',
    premise: source.premise ?? '',
    currentArcIndex: source.currentArcIndex ?? 0,
    directorSettings: source.directorSettings,
    currentNodeId: null,
    lastActiveAt: new Date(),
  });
  const newPlaythroughId = playthrough._id;

  // Playthrough-level map nodes (created during this playthrough).
  const ptNodes = await leanAll(MapNode, { playthroughId: source._id });
  for (const n of ptNodes) nodeIdMap.set(String(n._id), new mongoose.Types.ObjectId());
  if (ptNodes.length > 0) {
    await loose(MapNode).insertMany(
      ptNodes.map((n) => ({
        ...strip(n),
        _id: nodeIdMap.get(String(n._id)),
        worldId: newWorldId,
        playthroughId: newPlaythroughId,
        parentId: n.parentId ? nodeIdMap.get(String(n.parentId)) ?? null : null,
        neighbors: ((n.neighbors as mongoose.Types.ObjectId[] | undefined) ?? [])
          .map((id) => nodeIdMap.get(String(id)))
          .filter((v): v is mongoose.Types.ObjectId => Boolean(v)),
        connectedNodeIds: ((n.connectedNodeIds as mongoose.Types.ObjectId[] | undefined) ?? [])
          .map((id) => nodeIdMap.get(String(id)))
          .filter((v): v is mongoose.Types.ObjectId => Boolean(v)),
      })),
    );
  }

  // Arcs.
  const arcIdMap = new Map<string, mongoose.Types.ObjectId>();
  const arcs = await leanAll(Arc, { playthroughId: source._id });
  for (const a of arcs) arcIdMap.set(String(a._id), new mongoose.Types.ObjectId());
  if (arcs.length > 0) {
    await loose(Arc).insertMany(
      arcs.map((a) => ({ ...strip(a), _id: arcIdMap.get(String(a._id)), playthroughId: newPlaythroughId })),
    );
  }

  // Chapters (remap arcId + choices[].travelTo → forked node ids).
  const chapterIdMap = new Map<string, mongoose.Types.ObjectId>();
  const chapters = await leanAll(Chapter, { playthroughId: source._id });
  for (const ch of chapters) chapterIdMap.set(String(ch._id), new mongoose.Types.ObjectId());
  if (chapters.length > 0) {
    await loose(Chapter).insertMany(
      chapters.map((ch) => {
        const choices = ((ch.choices as Array<LooseDoc> | undefined) ?? []).map((c) => ({
          ...c,
          travelTo: c.travelTo ? String(nodeIdMap.get(String(c.travelTo)) ?? '') || null : null,
        }));
        return {
          ...strip(ch),
          _id: chapterIdMap.get(String(ch._id)),
          playthroughId: newPlaythroughId,
          arcId: arcIdMap.get(String(ch.arcId)) ?? new mongoose.Types.ObjectId(),
          choices,
        };
      }),
    );
  }

  // Characters (remap createdInChapterId).
  const characterIdMap = new Map<string, mongoose.Types.ObjectId>();
  const characters = await leanAll(Character, { playthroughId: source._id });
  for (const c of characters) characterIdMap.set(String(c._id), new mongoose.Types.ObjectId());
  if (characters.length > 0) {
    await loose(Character).insertMany(
      characters.map((c) => ({
        ...strip(c),
        _id: characterIdMap.get(String(c._id)),
        playthroughId: newPlaythroughId,
        worldId: newWorldId,
        userId,
        createdInChapterId: c.createdInChapterId ? chapterIdMap.get(String(c.createdInChapterId)) ?? null : null,
      })),
    );
  }

  const remapChapter = (v: unknown): mongoose.Types.ObjectId | null =>
    v ? chapterIdMap.get(String(v)) ?? null : null;

  // Items / special items / organizations.
  const items = await leanAll(Item, { playthroughId: source._id });
  if (items.length > 0) {
    await loose(Item).insertMany(
      items.map((it) => ({
        ...strip(it),
        _id: new mongoose.Types.ObjectId(),
        playthroughId: newPlaythroughId,
        createdInChapterId: remapChapter(it.createdInChapterId),
      })),
    );
  }

  const specialItems = await leanAll(SpecialItem, { playthroughId: source._id });
  if (specialItems.length > 0) {
    await loose(SpecialItem).insertMany(
      specialItems.map((si) => ({
        ...strip(si),
        _id: new mongoose.Types.ObjectId(),
        playthroughId: newPlaythroughId,
        createdInChapterId: remapChapter(si.createdInChapterId),
      })),
    );
  }

  const orgs = await leanAll(Organization, { playthroughId: source._id });
  if (orgs.length > 0) {
    await loose(Organization).insertMany(
      orgs.map((o) => ({
        ...strip(o),
        _id: new mongoose.Types.ObjectId(),
        playthroughId: newPlaythroughId,
        worldId: newWorldId,
        userId,
        createdInChapterId: remapChapter(o.createdInChapterId),
      })),
    );
  }

  // Relationships (remap characterA/B).
  const rels = await leanAll(Relationship, { playthroughId: source._id });
  const relDocs = rels
    .map((r) => {
      const a = characterIdMap.get(String(r.characterA));
      const b = characterIdMap.get(String(r.characterB));
      if (!a || !b) return null;
      return {
        ...strip(r),
        _id: new mongoose.Types.ObjectId(),
        playthroughId: newPlaythroughId,
        characterA: a,
        characterB: b,
      };
    })
    .filter((v) => v !== null) as LooseDoc[];
  if (relDocs.length > 0) await loose(Relationship).insertMany(relDocs);

  // Point the new playthrough at the forked current node.
  if (source.currentNodeId) {
    const mapped = nodeIdMap.get(String(source.currentNodeId));
    if (mapped) {
      await loose(Playthrough).updateOne({ _id: newPlaythroughId }, { $set: { currentNodeId: mapped } });
    }
  }

  return { worldId: newWorldId, playthroughId: newPlaythroughId };
}