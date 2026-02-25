import { GOOGLE_IMG_SCRAP } from "google-img-scrap";
import { join } from "path";
import sharp from "sharp";
import { sanitizeWord } from "./sanitize_word";

const TEMP_DIR = "temp";
const MAX_IMAGE_SIZE = [500, 500]; // Configurable
const NUM_GOOGLE_IMAGES = 10; // Configurable
const GOOGLE_IMAGES_LANGUAGE = "en"; // Configurable

export async function downloadImages(query, page = 0, language = null) {
  const numImages = NUM_GOOGLE_IMAGES;
  const end = numImages * (page + 1);
  const offset = numImages * page + (page > 0 ? 1 : 0);

  const results = await GOOGLE_IMG_SCRAP({
    search: query,
    limit: end,
    language: language || GOOGLE_IMAGES_LANGUAGE,
  });

  // Download images and save them to temp directory
  const downloadPromises = results.result
    .slice(offset)
    .map(async (img, index) => {
      const response = await fetch(img.url);
      const buffer = await response.arrayBuffer();
      const fileName = `${sanitizeWord(query)}_${index}.jpg`;
      const filePath = join(TEMP_DIR, fileName);

      await Bun.write(filePath, buffer);
      return filePath;
    });

  return await Promise.all(downloadPromises);
}

export async function generateThumbnail(path) {
  const filename = path.substring(0, path.lastIndexOf("."));
  const ext = path.substring(path.lastIndexOf("."));
  const thumbFilename = `${filename}.thumb${ext}`;

  await sharp(path)
    .resize(...MAX_IMAGE_SIZE)
    .toFile(thumbFilename);

  return thumbFilename;
}

export async function formatJsonImagePath(jsonPath) {
  if (jsonPath.startsWith("data:image")) {
    return await saveBase64ImageData(jsonPath);
  } else {
    const match = jsonPath.match(/temp.*/);
    if (!match) throw new Error("Invalid image path");

    const imagePath = decodeURIComponent(match[0]);
    return join(process.cwd(), imagePath);
  }
}

export async function saveBase64ImageData(dataString) {
  const match = dataString.match(/data:(image\/.*);base64,(.*)/);
  if (!match || match.length < 3) throw new Error("Invalid base64 image data");

  const [, mimeType, base64Data] = match;
  const ext = `.${mimeType.split("/")[1]}`;
  const buffer = Buffer.from(base64Data, "base64");

  const tempFile = join(TEMP_DIR, `temp_${Date.now()}${ext}`);
  await Bun.write(tempFile, buffer);

  return tempFile;
}
