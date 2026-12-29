import express from "express";
import { GoogleGenAI } from "@google/genai";

const app = express();
const port = process.env.PORT || 10000;

// Gemini API കീ ഇനിഷ്യലൈസ് ചെയ്യുന്നു
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY
});

const GEMINI_MODEL = "gemini-3.5-flash-lite";

let latestImage = null;
let latestAnswer = "Waiting for photo...";
let latestUpdatedAt = null;

// JSON, raw body സപ്പോർട്ട് (ചിത്രങ്ങൾ സ്വീകരിക്കാൻ)
app.use(express.json({ limit: "5mb" }));
app.use(express.raw({ type: "image/jpeg", limit: "5mb" }));

// CORS ഹെഡറുകൾ (ESP32-CAM കണക്റ്റ് ചെയ്യാൻ)
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Headers", "Origin, X-Requested-With, Content-Type, Accept");
  res.header("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  next();
});

// 1. ഹോം പേജ് (സെർവർ റണ്ണിങ് ആണോ എന്ന് നോക്കാൻ)
app.get("/", (req, res) => {
  res.send("GEMCAM AI CALCULATOR SERVER IS RUNNING");
});

// 2. ESP32-CAM ചിത്രം അപ്‌ലോഡ് ചെയ്യുന്ന എൻഡ്‌പോയിന്റ്
app.post("/upload", async (req, res) => {
  try {
    if (!req.body || req.body.length === 0) {
      return res.status(400).send("No image data received");
    }

    const base64Image = req.body.toString("base64");
    latestImage = base64Image;
    latestUpdatedAt = new Date().toISOString();
    latestAnswer = "Analyzing photo...";

    res.send("Image received successfully");

    // പശ്ചാത്തലത്തിൽ ജെമിനി വഴി ഉത്തരം കണ്ടെത്തുന്നു
    solveImage(base64Image);
  } catch (err) {
    console.error("Upload error:", err);
    res.status(500).send("Error uploading image");
  }
});

// 3. ഫോൺ ബ്രൗസറിന് ഉത്തരം നൽകുന്ന എൻഡ്‌പോയിന്റ്
app.get("/answer", (req, res) => {
  res.json({
    answer: latestAnswer,
    updatedAt: latestUpdatedAt
  });
});

// 4. Gemini ഉപയോഗിച്ച് ചിത്രം വിശകലനം ചെയ്യുന്ന ഫംഗ്ഷൻ
async function solveImage(imageBase64) {
  const prompt = `
You are GEMCAM AI, a careful school question solver.

IMPORTANT INSTRUCTIONS:
1. Inspect the entire image carefully.
2. Determine whether it contains a mathematics problem, school question, worksheet, textbook page or exam paper.
3. Read all visible numbers, mathematical signs, units, symbols and instructions before solving.
4. If it contains a mathematics problem, identify the exact problem and solve it step by step.
5. Verify arithmetic and the final result before replying.
6. For algebra, show the essential rearrangement and solution.
7. For geometry, use the visible measurements and explain the method briefly.
8. For physics and chemistry, give the relevant formula, substitution and final answer with units where applicable.
9. If several questions appear, solve the clearest main question first.
10. Never merely say "this is a question paper". Actually answer the visible question.
11. Never invent unreadable numbers or symbols. If the question cannot be read reliably, ask for a clearer photo.
12. If no academic question is present, briefly describe what is visible.

OUTPUT FORMAT:
Question: [short transcription of the problem]
Working: [short calculation or explanation]
Answer: [final answer]

Use plain text only. Keep the response concise for a small display. Do not omit the actual final answer.
`;

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          inlineData: {
            mimeType: "image/jpeg",
            data: imageBase64
          }
        },
        prompt
      ]
    });

    latestAnswer = response.text || "No response text received from AI.";
  } catch (error) {
    console.error("Gemini Error:", error);
    latestAnswer = "AI Analysis failed: " + error.message;
  }
}

app.listen(port, () => {
  console.log(`Server listening on port ${port}`);
});
