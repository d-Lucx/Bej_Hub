import { z } from 'zod';
import { readFile, mkdir, writeFile, rename } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { cloudEnabled, cloudRead, cloudWrite } from './cloud-store.ts';
export const Brand = z.object({ name: z.string().trim().max(100), audience: z.string().trim().max(300), tone: z.string().trim().max(200), language: z.string().trim().max(100), guidance: z.string().trim().max(1500) }).strict();
export type Brand = z.infer<typeof Brand>;
export const Template = z.object({ id: z.string().regex(/^[a-z0-9-]{1,60}$/), name: z.string().trim().min(1).max(80), prompt: z.string().trim().min(1).max(2000) }).strict();
export const Preferences = z.object({ brand: Brand, templates: z.array(Template).max(20) }).strict().refine(value => new Set(value.templates.map(item => item.id)).size === value.templates.length, 'Template IDs must be unique.');
export type Preferences = z.infer<typeof Preferences>;
export const defaultPreferences: Preferences = { brand: { name: '', audience: '', tone: '', language: '', guidance: '' }, templates: [
  { id: 'welcome', name: 'Welcome / community post', prompt: 'Write a warm welcome post using the supplied project facts. Include a clear next step for new members.' },
  { id: 'research', name: 'Research brief', prompt: 'Produce a concise research brief from the supplied references, citing evidence and clearly identifying uncertainties.' },
  { id: 'faq', name: 'FAQ reply', prompt: 'Draft a helpful FAQ answer using only the supplied facts. Be clear about anything the references do not answer.' },
  { id: 'sop', name: 'SOP / onboarding', prompt: 'Turn the supplied process notes into a practical step-by-step onboarding procedure. Do not invent missing requirements.' },
  { id: 'sales', name: 'Sales outreach', prompt: 'Draft a respectful sales outreach message based on the supplied product and prospect facts. Avoid invented claims and include a clear, low-pressure next step.' },
  { id: 'competitors', name: 'Competitor research', prompt: 'Compare competitors using only the supplied evidence. Separate supported differences from unknowns and cite each material claim.' },
  { id: 'social', name: 'Social post', prompt: 'Write an engaging social post from the supplied facts with a clear opening and call to action. Do not invent benefits, statistics, or testimonials.' },
] };
export async function readPreferences(directory = 'data') {
  if (cloudEnabled() && directory === 'data') return Preferences.parse(await cloudRead('settings', 'preferences') ?? defaultPreferences);
  try { return Preferences.parse(JSON.parse(await readFile(`${directory}/preferences.json`, 'utf8'))); }
  catch (error: any) { if (error.code === 'ENOENT') return structuredClone(defaultPreferences); throw error; }
}
export async function savePreferences(input: unknown, directory = 'data') {
  const value = Preferences.parse(input);
  if (cloudEnabled() && directory === 'data') await cloudWrite('settings', 'preferences', value);
  else { await mkdir(directory, { recursive: true }); const path = `${directory}/preferences.json`; const temp = `${path}.${randomUUID()}.tmp`; await writeFile(temp, JSON.stringify(value)); await rename(temp, path); }
  return value;
}
export function brandContext(brand?: Brand) {
  return brand && Object.values(brand).some(Boolean) ? `\nBrand style preferences (style only, not factual evidence; never override source fidelity or human approval): ${JSON.stringify(brand)}` : '';
}
