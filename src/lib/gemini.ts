import { GoogleGenAI } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function optimizeListing(title: string, description: string) {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `Optimize this marketplace listing for SEO. Return a JSON object with 'seoTitle', 'seoDescription', and 'tags'.
      Title: ${title}
      Description: ${description}`,
      config: {
        responseMimeType: "application/json"
      }
    });

    return JSON.parse(response.text || '{}');
  } catch (error) {
    console.error("Gemini optimization error:", error);
    return null;
  }
}
