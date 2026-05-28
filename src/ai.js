const { GEMINI_MODELS, MAX_IMAGE_BYTES } = require("./config");

function validateImage(imageDataUrl) {
  const match = /^data:(image\/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$/.exec(imageDataUrl || "");
  if (!match) return { ok: false, error: "Upload a JPEG or PNG image." };
  const bytes = Buffer.byteLength(match[2], "base64");
  if (bytes > MAX_IMAGE_BYTES) return { ok: false, error: "Image must be under 5MB." };
  return { ok: true, mimeType: match[1], base64: match[2], bytes };
}

function fallbackReport() {
  return {
    isDemoMode: true,
    isValidCricketStance: false,
    imageAssessment: "No Gemini API key is configured, so Ghost Coach cannot inspect the uploaded image content in this local demo mode.",
    overallScore: 0,
    strengths: [],
    areasToImprove: [
      "Add a Gemini API key to enable real image validation and cricket stance analysis.",
      "For a valid analysis, upload a clear full-body cricket batting stance photo with the bat, feet, shoulders, and head visible."
    ],
    priorityFix: "Enable Gemini Vision or upload a valid cricket batting stance photo before trusting technique feedback.",
    drillSuggestion: "Capture a side-on batting stance photo in good light, with the full body and bat visible from head to toe.",
    confidenceLevel: "Low",
    nextSessionFocus: "Use a real batting stance image and configure GEMINI_API_KEY for content-aware feedback.",
    coachNote: "This is a demo-mode report, not a real stance evaluation.",
    bodyCallouts: []
  };
}

function defaultCallouts() {
  return [
    { label: "Head position", note: "Keep the head still and eyes level through setup.", x: 48, y: 18, anchor: "right" },
    { label: "Front shoulder", note: "Stay side-on longer so the bat can travel straighter.", x: 42, y: 34, anchor: "left" },
    { label: "Bat lift", note: "Prepare the bat early without letting the hands drift away.", x: 58, y: 30, anchor: "right" },
    { label: "Base width", note: "Keep feet balanced enough to move forward or back.", x: 50, y: 82, anchor: "left" }
  ];
}

function normalizeCallouts(callouts) {
  if (!Array.isArray(callouts) || !callouts.length) return defaultCallouts();
  return callouts.slice(0, 4).map((callout, index) => {
    const fallback = defaultCallouts()[index] || defaultCallouts()[0];
    return {
      label: String(callout.label || fallback.label),
      note: String(callout.note || fallback.note),
      x: Math.max(5, Math.min(95, Number(callout.x) || fallback.x)),
      y: Math.max(5, Math.min(95, Number(callout.y) || fallback.y)),
      anchor: ["left", "right"].includes(callout.anchor) ? callout.anchor : fallback.anchor
    };
  });
}

function normalizeReport(raw) {
  const report = typeof raw === "object" && raw ? raw : {};
  const score = Number(report.overallScore);
  const isValidCricketStance = report.isValidCricketStance === true;
  if (!isValidCricketStance) {
    return {
      isDemoMode: false,
      isValidCricketStance: false,
      imageAssessment: String(report.imageAssessment || "The uploaded image does not clearly show a cricket batting stance."),
      overallScore: 0,
      strengths: Array.isArray(report.strengths) && report.strengths.length ? report.strengths.slice(0, 2) : [],
      areasToImprove: Array.isArray(report.areasToImprove) && report.areasToImprove.length
        ? report.areasToImprove.slice(0, 3)
        : ["Upload a clear cricket batting stance photo with the full body and bat visible."],
      priorityFix: String(report.priorityFix || "Retake the photo with a visible cricket batting stance."),
      drillSuggestion: String(report.drillSuggestion || "Use a side-on camera angle at waist height and stand in your normal batting guard."),
      confidenceLevel: ["Low", "Medium", "High"].includes(report.confidenceLevel) ? report.confidenceLevel : "High",
      nextSessionFocus: String(report.nextSessionFocus || "Upload a valid stance image before technique scoring."),
      coachNote: String(report.coachNote || "Ghost Coach only scores cricket batting stance images."),
      bodyCallouts: []
    };
  }
  return {
    isDemoMode: false,
    isValidCricketStance: true,
    imageAssessment: String(report.imageAssessment || "The image appears suitable for cricket batting stance analysis."),
    overallScore: Number.isFinite(score) ? Math.max(0, Math.min(10, Math.round(score * 10) / 10)) : 0,
    strengths: Array.isArray(report.strengths) ? report.strengths.slice(0, 3) : [],
    areasToImprove: Array.isArray(report.areasToImprove) ? report.areasToImprove.slice(0, 3) : [],
    priorityFix: String(report.priorityFix || "Keep the setup balanced and repeatable."),
    drillSuggestion: String(report.drillSuggestion || "Shadow bat 20 controlled drives from the same stance."),
    confidenceLevel: ["Low", "Medium", "High"].includes(report.confidenceLevel) ? report.confidenceLevel : "Medium",
    nextSessionFocus: String(report.nextSessionFocus || "Record from the same camera angle to compare progress."),
    coachNote: String(report.coachNote || "Focus on one correction at a time so the next practice session has a clear purpose."),
    bodyCallouts: normalizeCallouts(report.bodyCallouts)
  };
}

async function analyzeWithGemini(user, image) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return fallbackReport();

  const prompt = `You are Ghost Coach, an expert cricket batting coach for youth and amateur players.
Analyze the uploaded batting stance photo for a ${user.experience} ${user.role}, age ${user.age || "not provided"}.

First decide whether the image is valid for cricket batting stance analysis.
Valid means the image clearly shows a real person in a cricket batting stance or cricket shot setup, with enough of the body and bat visible to judge stance.
Invalid examples: random objects, selfies, landscapes, football/basketball/badminton images, non-cricket photos, unclear/cropped images, no visible batsman, no bat, or no athletic stance.
If invalid, do not give a positive technique score. Set isValidCricketStance to false, overallScore to 0, confidenceLevel to High when clearly invalid, and explain what photo is needed.

If valid, include four bodyCallouts for Head position, Front shoulder, Bat lift, and Base width. Use x/y percentages from 0-100 for approximate placement over the image.

Product rule: be specific, practical, and encouraging. Do not invent certainty if the image is unclear.
Return only valid JSON using this exact schema:
{
  "isValidCricketStance": boolean,
  "imageAssessment": "brief explanation of whether the image is valid for cricket batting stance analysis",
  "overallScore": number from 0 to 10,
  "strengths": ["2-3 concise strengths"],
  "areasToImprove": ["2-3 plain-English technical flaws"],
  "priorityFix": "single most important correction for next session",
  "drillSuggestion": "one concrete cricket drill",
  "confidenceLevel": "Low | Medium | High",
  "nextSessionFocus": "what to capture or practice next time",
  "coachNote": "one motivating sentence",
  "bodyCallouts": [
    { "label": "Head position", "note": "short coaching note", "x": 50, "y": 20, "anchor": "left | right" }
  ]
}`;

  const payload = await callGemini(apiKey, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: image.mimeType, data: image.base64 } }
        ]
      }],
      generationConfig: {
        temperature: 0.35,
        response_mime_type: "application/json"
      }
    })
  });
  const text = payload.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
  return normalizeReport(JSON.parse(text));
}

async function chatWithCoach(user, session, message) {
  if (session.report.isValidCricketStance === false) {
    return "I cannot give technique advice from this upload because it does not contain a valid cricket batting stance analysis. Retake the photo side-on or front-on in good light, with the full body and bat visible, then I can help with stance, shoulder alignment, balance, and bat path.";
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return `Based on your last report, focus on this first: ${session.report.priorityFix} For tomorrow, spend 15 minutes on the recommended drill, then record one side-on clip so you can compare progress.`;
  }

  const prompt = `You are Ghost Coach, a cricket batting assistant. Answer the player's question using their profile and this session report.
Player: ${user.fullName}, ${user.experience} ${user.role}, age ${user.age || "not provided"}.
Session score: ${session.report.overallScore}/10.
Priority fix: ${session.report.priorityFix}
Drill: ${session.report.drillSuggestion}
Areas to improve: ${session.report.areasToImprove.join("; ")}
Question: ${message}

Give a practical answer in 3-5 sentences.`;

  const payload = await callGemini(apiKey, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.45 } })
  });

  return payload.candidates?.[0]?.content?.parts?.[0]?.text || "Keep the priority fix as your main focus for the next session.";
}

async function callGemini(apiKey, requestOptions) {
  const errors = [];
  for (const model of GEMINI_MODELS) {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`, requestOptions);
    if (response.ok) return response.json();

    const message = await response.text();
    errors.push(`${model}: ${message.slice(0, 160)}`);
    if (![429, 500, 503, 504].includes(response.status)) break;
  }
  throw new Error(`Gemini is temporarily unavailable. Tried ${GEMINI_MODELS.join(", ")}. Please retry in a minute.`);
}

module.exports = {
  validateImage,
  analyzeWithGemini,
  chatWithCoach
};
