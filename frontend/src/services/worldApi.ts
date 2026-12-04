import { api } from './api';
import type { World, SpecialItemTemplate, ResourceTemplate } from '@/types';
import type { OrganizationTemplate } from '@/types/entities';
import type { MapData } from './mapApi';

export type { World, ResourceTemplate, SpecialItemTemplate, SpecialItemFieldDefinition } from '@/types';
export type { Continent, Region, MapData } from './mapApi';

/** Card metadata for a quick-start world template (from GET /worlds/templates). */
export interface WorldTemplateSummary {
  id: string;
  name: string;
  description: string;
  genre: World['genre'];
  resourceCount: number;
  locationResourceCount: number;
  specialItemCount: number;
  organizationCount: number;
}

/** Full quick-start world template (from GET /worlds/templates/:id). */
export interface WorldTemplateDetail {
  id: string;
  name: string;
  description: string;
  genre: World['genre'];
  resourceTemplates: ResourceTemplate[];
  locationResourceTemplates?: ResourceTemplate[];
  specialItemTemplates?: SpecialItemTemplate[];
  organizationTemplates?: OrganizationTemplate[];
}

export async function listWorlds(): Promise<World[]> {
  const { data } = await api.get('/worlds');
  return data.worlds;
}

export async function getWorld(id: string): Promise<{ world: World; specialItemTemplates: SpecialItemTemplate[] }> {
  const { data } = await api.get(`/worlds/${id}`);
  return { world: data.world, specialItemTemplates: data.specialItemTemplates || [] };
}

export async function createWorld(payload: Partial<World> & { specialItemTemplates?: SpecialItemTemplate[] }): Promise<{ world: World; specialItemTemplates: SpecialItemTemplate[]; mapData?: MapData }> {
  const { data } = await api.post('/worlds', payload);
  return { world: data.world, specialItemTemplates: data.specialItemTemplates || [], mapData: data.mapData };
}

export async function updateWorld(id: string, payload: Partial<World>): Promise<World> {
  const { data } = await api.put(`/worlds/${id}`, payload);
  return data.world;
}

export async function deleteWorld(id: string): Promise<void> {
  await api.delete(`/worlds/${id}`);
}

export async function createFromTemplate(templateId: string, name: string): Promise<{ world: World; specialItemTemplates: SpecialItemTemplate[] }> {
  const { data } = await api.post(`/worlds/from-template/${templateId}`, { name });
  return { world: data.world, specialItemTemplates: data.specialItemTemplates || [] };
}

/** List quick-start world template summaries for the template gallery. */
export async function listTemplates(): Promise<WorldTemplateSummary[]> {
  const { data } = await api.get('/worlds/templates');
  return data.templates;
}

/** Fetch a single quick-start world template's full definition. */
export async function getTemplate(templateId: string): Promise<WorldTemplateDetail> {
  const { data } = await api.get(`/worlds/templates/${templateId}`);
  return data.template;
}

// Special Item Template CRUD
export async function listSpecialItemTemplates(worldId: string): Promise<SpecialItemTemplate[]> {
  const { data } = await api.get(`/worlds/${worldId}/special-item-templates`);
  return data.specialItemTemplates;
}

export async function createSpecialItemTemplate(worldId: string, template: Omit<SpecialItemTemplate, '_id' | 'worldId'>): Promise<SpecialItemTemplate> {
  const { data } = await api.post(`/worlds/${worldId}/special-item-templates`, template);
  return data.specialItemTemplate;
}

export async function updateSpecialItemTemplate(id: string, payload: Partial<SpecialItemTemplate>): Promise<SpecialItemTemplate> {
  const { data } = await api.put(`/special-item-templates/${id}`, payload);
  return data.specialItemTemplate;
}

export async function deleteSpecialItemTemplate(id: string): Promise<void> {
  await api.delete(`/special-item-templates/${id}`);
}
