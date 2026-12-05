/**
 * Fork service — clone a shared world or playthrough into another user's account.
 *
 * There is no shared-play: a fork produces an independent copy the new owner can
 * play. Forking a playthrough forks its world first (geography + templates), then
 * copies the playthrough and its narrative children, remapping every cross-
 * reference (regions, locations, chapters, characters) to the new ids.
 */

import mongoose from 'mongoose';
import { World } from '../models/World';
import { Playthrough } from '../models/Playthrough';
import { Arc } from '../models/Arc';
import { Chapter } from '../models/Chapter';
import { Character } from '../models/Character';
import { Item } from '../models/Item';
import { SpecialItem } from '../models/SpecialItem';
import { Location } from '../models/Location';
import { Organization } from '../models/Organization';
import { Relationship } from '../models/Relationship';
import { Continent } from '../models/Continent';
import { Region } from '../models/Region';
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
  regionIdMap: Map<string, mongoose.Types.ObjectId>;
}

/** Copy a world (templates + geography + special item templates) for `userId`. */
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

  // Geography: continents → regions.
  const regionIdMap = new Map<string, mongoose.Types.ObjectId>();
  const continents = await leanAll(Continent, { worldId: sourceWorldId });
  const continentIdMap = new Map<string, mongoose.Types.ObjectId>();
  for (const c of continents) {
    const newId = new mongoose.Types.ObjectId();
    continentIdMap.set(String(c._id), newId);
    await loose(Continent).create({ ...strip(c), _id: newId, worldId: newWorldId, regions: [], neighborContinents: [] });
  }

  const regions = await leanAll(Region, { continentId: { $in: [...continentIdMap.keys()] } });
  for (const r of regions) {
    const newId = new mongoose.Types.ObjectId();
    regionIdMap.set(String(r._id), newId);
    await loose(Region).create({
      ...strip(r),
      _id: newId,
      continentId: continentIdMap.get(String(r.continentId)),
      locations: [],
      neighborRegions: [],
    });
  }

  // Second pass: wire neighborRegions + continent.regions to the new ids.
  for (const r of regions) {
    const neighbors = (r.neighborRegions as mongoose.Types.ObjectId[] | undefined) ?? [];
    if (neighbors.length > 0) {
      await loose(Region).updateOne(
        { _id: regionIdMap.get(String(r._id)) },
        {
          $set: {
            neighborRegions: neighbors
              .map((n) => regionIdMap.get(String(n)))
              .filter((v): v is mongoose.Types.ObjectId => Boolean(v)),
          },
        },
      );
    }
  }
  for (const c of continents) {
    const regionIds = (c.regions as mongoose.Types.ObjectId[] | undefined) ?? [];
    const neighborIds = (c.neighborContinents as mongoose.Types.ObjectId[] | undefined) ?? [];
    const newRegionIds = regionIds
      .map((id) => regionIdMap.get(String(id)))
      .filter((v): v is mongoose.Types.ObjectId => Boolean(v));
    const newNeighborIds = neighborIds
      .map((id) => continentIdMap.get(String(id)))
      .filter((v): v is mongoose.Types.ObjectId => Boolean(v));
    if (newRegionIds.length > 0 || newNeighborIds.length > 0) {
      await loose(Continent).updateOne(
        { _id: continentIdMap.get(String(c._id)) },
        {
          $set: {
            regions: newRegionIds,
            neighborContinents: newNeighborIds,
          },
        },
      );
    }
  }

  return { worldId: newWorldId, regionIdMap };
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

  const { worldId: newWorldId, regionIdMap } = await forkWorld(String(source.worldId), userId);

  const playthrough = await loose(Playthrough).create({
    name: `${String(source.name)}${FORK_SUFFIX}`,
    worldId: newWorldId,
    userId,
    status: 'active',
    premise: source.premise ?? '',
    currentArcIndex: source.currentArcIndex ?? 0,
    directorSettings: source.directorSettings,
    currentLocationId: null,
    lastActiveAt: new Date(),
  });
  const newPlaythroughId = playthrough._id;

  // Locations first — chapters' choices[].travelTo and the playthrough's
  // currentLocationId reference location ids.
  const locationIdMap = new Map<string, mongoose.Types.ObjectId>();
  const locations = await leanAll(Location, { playthroughId: source._id });
  for (const loc of locations) locationIdMap.set(String(loc._id), new mongoose.Types.ObjectId());
  if (locations.length > 0) {
    await loose(Location).insertMany(
      locations.map((loc) => ({
        ...strip(loc),
        _id: locationIdMap.get(String(loc._id)),
        playthroughId: newPlaythroughId,
        regionId: regionIdMap.get(String(loc.regionId)) ?? new mongoose.Types.ObjectId(),
        connectedLocations: ((loc.connectedLocations as mongoose.Types.ObjectId[] | undefined) ?? [])
          .map((id) => locationIdMap.get(String(id)))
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

  // Chapters (remap arcId + choices[].travelTo).
  const chapterIdMap = new Map<string, mongoose.Types.ObjectId>();
  const chapters = await leanAll(Chapter, { playthroughId: source._id });
  for (const ch of chapters) chapterIdMap.set(String(ch._id), new mongoose.Types.ObjectId());
  if (chapters.length > 0) {
    await loose(Chapter).insertMany(
      chapters.map((ch) => {
        const choices = ((ch.choices as Array<LooseDoc> | undefined) ?? []).map((c) => ({
          ...c,
          travelTo: c.travelTo ? String(locationIdMap.get(String(c.travelTo)) ?? '') || null : null,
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

  // Point the new playthrough at the forked current location.
  if (source.currentLocationId) {
    const mapped = locationIdMap.get(String(source.currentLocationId));
    if (mapped) {
      await loose(Playthrough).updateOne({ _id: newPlaythroughId }, { $set: { currentLocationId: mapped } });
    }
  }

  return { worldId: newWorldId, playthroughId: newPlaythroughId };
}