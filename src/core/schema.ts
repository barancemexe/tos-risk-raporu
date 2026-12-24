import { z } from 'zod';
import { CATEGORY_IDS } from './categories.ts';

// Modelin üretebileceği tek şey budur. Skor, bağlantı, eylem veya serbest metin alanı yoktur.
export const FindingSchema = z.strictObject({
  category: z.enum(CATEGORY_IDS),
  severity: z.enum(['low', 'medium', 'high']).describe('How harmful the clause is for the user'),
  confidence: z.enum(['low', 'medium', 'high']).describe('low if the clause is ambiguous'),
  quote: z.string().describe('Verbatim contiguous copy from the document, one or two sentences'),
  explanation_tr: z.string().describe('One or two plain Turkish sentences describing what the quote says'),
});
export const ModelOutputSchema = z.strictObject({ findings: z.array(FindingSchema) });
export type ModelFinding = z.infer<typeof FindingSchema>;
export type ModelOutput = z.infer<typeof ModelOutputSchema>;

export function outputJsonSchema(): Record<string, unknown> {
  const { $schema: _, ...schema } = z.toJSONSchema(ModelOutputSchema) as Record<string, unknown>;
  return schema;
}

export class ModelOutputError extends Error {}

export function parseModelOutput(raw: string): ModelOutput {
  let json: unknown;
  try { json = JSON.parse(raw); } catch { throw new ModelOutputError('Model geçerli JSON döndürmedi.'); }
  const parsed = ModelOutputSchema.safeParse(json);
  if (!parsed.success) throw new ModelOutputError('Model yanıtı şemaya uymuyor.');
  return parsed.data;
}
