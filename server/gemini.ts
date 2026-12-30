import { GoogleGenAI } from '@google/genai';

export interface AnalyzedPhotoMetadata {
  title: string;
  caption: string;
  category: string;
  tags: string[];
  suggestedLocation: string;
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export async function analyzePhotoWithGemini(
  base64Data: string,
  mimeType: string,
  filename: string
): Promise<AnalyzedPhotoMetadata> {
  const ai = getGeminiClient();

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: [
      {
        type: 'image',
        mime_type: mimeType,
        data: base64Data,
      },
      {
        type: 'text',
        text: `Analyze this photograph (filename: "${filename}") for a personal photo library. Provide a concise, natural title, a vivid 1-sentence caption for search indexing, one broad category (such as Landscapes, Beach, Pets, Travel, Food, Architecture, People, Nature, City, Night, or Everyday), 6 to 10 concrete visual search tags (objects, setting, mood, colors, time of day), and a likely generic location type if recognizable (otherwise empty string).`,
      },
    ],
    system_instruction:
      'You are a careful photo library archivist. Return strictly accurate descriptions grounded only in what is visible in the image.',
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Short 2-5 word descriptive title.' },
          caption: { type: 'string', description: 'One concise sentence describing the scene.' },
          category: { type: 'string', description: 'Single concise category label.' },
          tags: {
            type: 'array',
            items: { type: 'string' },
            description: 'Lowercase search tags describing objects, scenery, colors, and mood.',
          },
          suggestedLocation: {
            type: 'string',
            description: 'Likely city/region/setting type, or empty string if unclear.',
          },
        },
        required: ['title', 'caption', 'category', 'tags', 'suggestedLocation'],
      },
    },
  });

  const raw = interaction.output_text?.trim() || '{}';
  const parsed = JSON.parse(raw) as Partial<AnalyzedPhotoMetadata>;
  return {
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim().slice(0, 120) : filename,
    caption: typeof parsed.caption === 'string' ? parsed.caption.trim().slice(0, 500) : '',
    category: typeof parsed.category === 'string' && parsed.category.trim() ? parsed.category.trim().slice(0, 48) : 'Everyday',
    tags: Array.isArray(parsed.tags)
      ? parsed.tags
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t) => t.trim().toLowerCase().slice(0, 32))
          .slice(0, 15)
      : [],
    suggestedLocation: typeof parsed.suggestedLocation === 'string' ? parsed.suggestedLocation.trim().slice(0, 120) : '',
  };
}

export async function embedTextWithGemini(text: string): Promise<number[]> {
  const ai = getGeminiClient();
  const res = await ai.models.embedContent({
    model: 'gemini-embedding-2',
    contents: [text.slice(0, 2000)],
  });
  const values = res.embeddings?.[0]?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('Embedding response was empty.');
  }
  return values;
}

export async function embedImageAndTextWithGemini(
  base64Data: string,
  mimeType: string,
  textSummary: string
): Promise<number[]> {
  const ai = getGeminiClient();
  const res = await ai.models.embedContent({
    model: 'gemini-embedding-2',
    contents: [
      {
        inlineData: {
          data: base64Data,
          mimeType,
        },
      },
      textSummary.slice(0, 1000),
    ],
  });
  const values = res.embeddings?.[0]?.values;
  if (!Array.isArray(values) || values.length === 0) {
    throw new Error('Image embedding response was empty.');
  }
  return values;
}
