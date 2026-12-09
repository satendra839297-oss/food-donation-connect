import { GoogleGenAI } from '@google/genai';
import { generateMockDonationDescription } from '../src/shared/domain.ts';

export interface AIDescriptionResponse {
  description: string;
  mode: 'gemini' | 'mock';
  badge: string;
  model?: string;
}

function getConfiguredApiKey(): string | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return key;
}

export async function generateDonationDescription(input: {
  food: string;
  portions: number;
  prepared_at: string;
  allergens: string;
}): Promise<AIDescriptionResponse> {
  const apiKey = getConfiguredApiKey();

  if (!apiKey) {
    return {
      description: generateMockDonationDescription(input),
      mode: 'mock',
      badge: 'AI Demo – Mock Mode',
    };
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = [
    'Write a clear, warm, and informative surplus food donation description (2-3 sentences, max 420 characters) for community recipient organizations.',
    `Food item: ${input.food}`,
    `Available portions: ${input.portions}`,
    `Prepared at: ${input.prepared_at}`,
    `Allergens: ${input.allergens || 'None specified'}`,
    'Include practical pickup/handling details and clearly mention the allergens. Do not claim the platform certifies food safety. Output plain prose only, no markdown or bullet points.',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You assist campus canteens and donors in writing clear, accurate, welcoming surplus food descriptions while highlighting allergen transparency and food handling care.',
    },
  });

  const text = response.text?.trim();
  if (!text) {
    throw new Error('Gemini returned an empty description.');
  }

  return {
    description: text,
    mode: 'gemini',
    badge: 'Gemini AI',
    model: 'gemini-4-hydrogen',
  };
}
