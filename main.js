import AnkiConnect from "./anki_connect.js";
import * as ImageService from "./image_service.js";
import { getPronunctiation } from "./forvo.js";
import Handlebars from "handlebars";
import { readFileSync } from "fs";

const ankiConnect = new AnkiConnect();

// You might want to move this to a config file later
const AVAILABLE_LANGUAGES = ["it", "en", "es"];

// Load templates
const homeTemplate = Handlebars.compile(
  readFileSync("./templates/home.handlebars", "utf-8"),
);
const searchTemplate = Handlebars.compile(
  readFileSync("./templates/search.handlebars", "utf-8"),
);

// Route handlers
async function home() {
  const decks = await ankiConnect.getDeckNames();

  const html = homeTemplate({
    decks: decks.filter((deck) => deck.startsWith("Italiano::Simple")),
    languages: AVAILABLE_LANGUAGES,
  });

  return new Response(html, {
    headers: { "Content-Type": "text/html" },
  });
}

async function getDecks() {
  const decks = await ankiConnect.getDeckNames();
  return new Response(JSON.stringify(decks), {
    headers: { "Content-Type": "application/json" },
  });
}

async function searchImages(req) {
  const url = new URL(req.url);
  const query = url.searchParams.get("query");
  const page = parseInt(url.searchParams.get("page") || "0");
  const language = url.searchParams.get("language");

  const images = await ImageService.downloadImages(query, page, language);
  return new Response(JSON.stringify(images), {
    headers: { "Content-Type": "application/json" },
  });
}

async function search(req) {
  const url = new URL(req.url);
  const word = url.searchParams.get("word_query");
  const deckName = url.searchParams.get("deck_name");
  const language = url.searchParams.get("language");

  const audioFilename = await getPronunctiation(word, language);

  const html = searchTemplate({
    word,
    deckName,
    language,
    audioFilename,
  });

  return new Response(html, {
    headers: { "Content-Type": "text/html" },
  });
}

async function addNote(req) {
  try {
    const data = await req.json();

    // Convert base64 images to files if needed
    const imagePaths = JSON.parse(data.image_paths);
    const processedImagePaths = [];

    for (let imagePath of imagePaths) {
      if (imagePath.startsWith("data:image")) {
        // Save base64 image to temp file
        const match = imagePath.match(/data:(image\/.*);base64,(.*)/);
        if (match) {
          const [, mimeType, base64Data] = match;
          const ext = `.${mimeType.split("/")[1]}`;
          const buffer = Buffer.from(base64Data, "base64");
          const tempFile = `temp/temp_${Date.now()}${ext}`;
          await Bun.write(tempFile, buffer);
          processedImagePaths.push(tempFile);
        }
      } else {
        // Use existing file path
        processedImagePaths.push("./" + imagePath);
      }
    }

    // Add note to Anki
    await ankiConnect.addNote({
      deckName: data.deck,
      word: data.word,
      imagePaths: processedImagePaths,
      notes: data.notes,
      audioFilename: data.audioFilename,
      testSpelling: data.test_spelling,
    });

    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.log(error);
    return new Response(
      JSON.stringify({ success: false, error: error.message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
}

// Add this new route handler
async function serveFile(url) {
  const filePath = url.pathname.replace("/temp/", "");
  const file = Bun.file(`temp/${filePath}`);

  if (await file.exists()) {
    return new Response(file);
  }

  return new Response("File not found", { status: 404 });
}

const server = Bun.serve({
  port: 3000,
  routes: {
    "/": home,
    "/api/decks": getDecks,
    "/api/images": searchImages,
    "/search": search,
    "/add": {
      POST: addNote,
    },
  },

  async fetch(req) {
    const url = new URL(req.url);
    // const routeKey = `${req.method} ${url.pathname}`;

    // Handle file serving
    if (url.pathname.startsWith("/temp/")) {
      return await serveFile(url);
    }

    // const handler = routes[routeKey];
    // if (handler) {
    //   return await handler(url, req); // Pass both url and request
    // }

    return new Response("Not Found", { status: 404 });
  },
});

console.log(`Listening on http://localhost:${server.port}`);
