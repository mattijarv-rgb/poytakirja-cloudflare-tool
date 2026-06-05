const MAX_FILE_SIZE = 20 * 1024 * 1024;
const DEFAULT_MODEL = "gpt-5.4-mini";
const OPENAI_RESPONSES_URL = "https://api.openai.com/v1/responses";

const PROMPT = `Tuota kaupungin pöytäkirjasta erittäin tiivis HTML-fragmentti.

Poimi jokaisesta olennaisesta pykälästä vain:
- pykälänumero
- asian otsikko
- päätöksen lopputulos lyhyesti

Outputin pitää olla täsmälleen tätä rakennetta:

<h4><strong>[pykälänumero] § [asian otsikko]</strong></h4>
<p>[toimielimen päätös lyhyesti]</p>

Esimerkki:

<h4><strong>90 § Tietotilinpäätös 2025</strong></h4>
<p>Kaupunginhallitus merkitsi vuoden 2025 tietotilinpäätöksen tiedoksi.</p>

Älä käytä sanaa "Päätös:".
Älä käytä ingressiä.
Älä käytä yhteenvetoa.
Älä käytä taustoitusta.
Älä käytä listaa keskeisistä päätöksistä.
Älä käytä H1-, H2- tai H3-otsikoita.
Älä käytä Markdownia.
Älä tee kokonaista HTML-sivua.
Älä käytä <!doctype html> -määritystä.
Älä käytä <html>, <head>, <body> tai <main> -tageja.
Älä lisää selittäviä kappaleita päätöksen jälkeen.
Älä keksi tietoja, joita pöytäkirjasta ei löydy.

Sallitut HTML-tagit varsinaisessa outputissa ovat vain:
- <h4>
- <strong>
- <p>

Jos päätös on ehdollinen, määräaikainen tai etenee jatkokäsittelyyn, mainitse se lyhyesti samassa <p>-kappaleessa.`;

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
    },
  });
}

function isPdfFile(file) {
  const name = String(file.name || "").toLowerCase();
  return file.type === "application/pdf" || name.endsWith(".pdf");
}

function validatePdfUrl(value) {
  const trimmed = String(value || "").trim();

  if (!trimmed) {
    throw new Error("PDF-linkki puuttuu.");
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("PDF-linkki ei ole kelvollinen URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("PDF-linkin täytyy alkaa http:// tai https://.");
  }

  return parsed.toString();
}

async function fileToBase64(file) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;

  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }

  return btoa(binary);
}

function removeWrapperTags(text) {
  return text
    .replace(/<!doctype[^>]*>/gi, "")
    .replace(/<\/?(html|head|body|main)[^>]*>/gi, "");
}

export function cleanOutput(text) {
  let cleaned = String(text || "").trim();

  cleaned = cleaned
    .replace(/```(?:html)?\s*/gi, "")
    .replace(/```/g, "");

  cleaned = removeWrapperTags(cleaned)
    .replace(/Päätös:/gi, "")
    .replace(/Paatos:/gi, "")
    .replace(/<(?!\/?(?:h4|strong|p)\b)[^>]*>/gi, "")
    .replace(/<h4\b[^>]*>/gi, "<h4>")
    .replace(/<strong\b[^>]*>/gi, "<strong>")
    .replace(/<p\b[^>]*>/gi, "<p>")
    .trim();

  if (!cleaned) {
    throw new Error("empty");
  }

  if (!/<h4>\s*<strong>[\s\S]+?<\/strong>\s*<\/h4>/i.test(cleaned)) {
    throw new Error("missing-heading");
  }

  if (!/<p>[\s\S]+?<\/p>/i.test(cleaned)) {
    throw new Error("missing-paragraph");
  }

  if (/^\s*#{1,3}\s+/m.test(cleaned)) {
    throw new Error("markdown-heading");
  }

  return cleaned;
}

function extractOutputText(data) {
  if (typeof data.output_text === "string") {
    return data.output_text;
  }

  if (!Array.isArray(data.output)) {
    return "";
  }

  return data.output
    .flatMap((item) => Array.isArray(item.content) ? item.content : [])
    .map((content) => content.text || "")
    .join("\n")
    .trim();
}

async function buildFileInput(formData) {
  const pdfFile = formData.get("pdfFile");

  if (pdfFile instanceof File && pdfFile.size > 0) {
    if (!isPdfFile(pdfFile)) {
      throw new Error("Ladattavan tiedoston täytyy olla PDF.");
    }

    if (pdfFile.size > MAX_FILE_SIZE) {
      throw new Error("PDF-tiedoston maksimikoko on 20 MB.");
    }

    const base64 = await fileToBase64(pdfFile);
    return {
      type: "input_file",
      filename: pdfFile.name || "poytakirja.pdf",
      file_data: `data:application/pdf;base64,${base64}`,
    };
  }

  const pdfUrl = validatePdfUrl(formData.get("pdfUrl"));
  return {
    type: "input_file",
    file_url: pdfUrl,
  };
}

export async function onRequestPost({ request, env }) {
  if (request.method !== "POST") {
    return jsonResponse({ error: "Vain POST-pyynnöt ovat sallittuja." }, 400);
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return jsonResponse({ error: "Lomakedataa ei voitu lukea." }, 400);
  }

  let fileInput;
  try {
    fileInput = await buildFileInput(formData);
  } catch (error) {
    return jsonResponse({ error: error.message || "Anna PDF-linkki tai lataa PDF-tiedosto." }, 400);
  }

  if (!env.OPENAI_API_KEY) {
    return jsonResponse({ error: "Palvelimen OpenAI API -avain puuttuu." }, 500);
  }

  const payload = {
    model: env.OPENAI_MODEL || DEFAULT_MODEL,
    input: [
      {
        role: "user",
        content: [
          fileInput,
          {
            type: "input_text",
            text: PROMPT,
          },
        ],
      },
    ],
  };

  let openAiResponse;
  try {
    openAiResponse = await fetch(OPENAI_RESPONSES_URL, {
      method: "POST",
      headers: {
        authorization: `Bearer ${env.OPENAI_API_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return jsonResponse({ error: "OpenAI API -pyyntö epäonnistui." }, 500);
  }

  const responseData = await openAiResponse.json().catch(() => ({}));

  if (!openAiResponse.ok) {
    return jsonResponse({ error: "OpenAI API palautti virheen. Yritä uudelleen." }, 500);
  }

  let html;
  try {
    html = cleanOutput(extractOutputText(responseData));
  } catch {
    return jsonResponse({
      error: "Tiivistelmän muotoa ei voitu varmistaa. Yritä uudelleen tai tarkista PDF.",
    }, 400);
  }

  return jsonResponse({ html });
}
