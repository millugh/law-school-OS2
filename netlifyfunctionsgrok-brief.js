// Netlify Function: /.netlify/functions/grok-brief
// Securely calls xAI's Chat Completions API with your XAI_API_KEY

const ALLOW_ORIGIN = "*"; // if you want to restrict, set your Netlify site domain

exports.handler = async (event) => {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": ALLOW_ORIGIN,
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  try {
    const { model = "grok-4", style = "concise", inputs = {} } = JSON.parse(event.body || "{}");

    // Build a strict schema so Grok returns structured JSON we can render predictably
    const response_format = {
      type: "json_schema",
      json_schema: {
        name: "case_brief",
        schema: {
          type: "object",
          additionalProperties: false,
          properties: {
            caseNameCitation: { type: "string" },
            course: { type: "string" },
            facts: { type: "string" },
            proceduralHistory: { type: "string" },
            issues: { type: "array", items: { type: "string" } },
            ruleOfLaw: { type: "string" },
            holding: { type: "string" },
            reasoning: { type: "string" },
            concurringOrDissenting: { type: "string" },
            analysis: { type: "string" },
            keyTakeaway: { type: "string" },
          },
          required: ["caseNameCitation","facts","proceduralHistory","issues","ruleOfLaw","holding","reasoning","keyTakeaway"]
        }
      }
    };

    const system = [
      "You are a law-school case-briefing assistant.",
      "Return a precise, class-ready brief using the JSON schema provided.",
      "Respect these length targets:",
      "• Case Name & Citation: one line.",
      "• Facts: a few tight paragraphs (only facts tied to the holding/arguments).",
      "• Procedural History: 1–2 sentences.",
      "• Issues: one or two concise questions starting with 'Whether'.",
      "• Rule of Law: 1–2 sentences.",
      "• Reasoning: 3–4 sentences explaining how/why the court applied the rule to the facts.",
      "• Holding: one clear sentence stating the outcome/legal principle.",
      "• Concurring/Dissenting and Your Analysis: brief, if provided.",
      "If a field is missing or unknowable from the user's text, set a short em dash (—) and do not invent.",
      `Style: ${style === "detailed" ? "More depth for study" : "Concise for class"}; plain English; neutral tone; no citations unless provided; no legal advice.`
    ].join("\n");

    const userPayload = {
      caseNameCitation: inputs.case || "",
      course: inputs.course || "",
      facts: inputs.facts || "",
      proceduralHistory: inputs.proceduralHistory || "",
      issues: inputs.issues || "",
      ruleOfLaw: inputs.ruleOfLaw || "",
      holding: inputs.holding || "",
      reasoning: inputs.reasoning || "",
      concurringOrDissenting: inputs.concurringOrDissenting || "",
      analysis: inputs.analysis || ""
    };

    // xAI API call (OpenAI-compatible)
    const resp = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.XAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          {
            role: "user",
            content:
              "Generate a structured case brief from the following inputs.\n" +
              "For 'issues', split into an array of concise 'Whether...' questions.\n" +
              JSON.stringify(userPayload)
          }
        ],
        response_format
      })
    });

    if (!resp.ok) {
      const text = await resp.text();
      return {
        statusCode: resp.status,
        headers: {
          "Access-Control-Allow-Origin": ALLOW_ORIGIN,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ error: "xAI error", details: text })
      };
    }

    const data = await resp.json();
    // When using json_schema, content is a JSON string; parse it.
    const content = data?.choices?.[0]?.message?.content || "{}";
    const brief = JSON.parse(content);

    return {
      statusCode: 200,
      headers: {
        "Access-Control-Allow-Origin": ALLOW_ORIGIN,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        brief,
        meta: data?.usage || {}
      })
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers: {
        "Access-Control-Allow-Origin": ALLOW_ORIGIN,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ error: "Server error", details: String(err) })
    };
  }
};
