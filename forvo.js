import { join } from "path";
import { sanitizeWord } from "./sanitize_word";

const TEMP_DIR = "temp";

export async function getPronunctiation(word, language) {
  const pronunctiationUrls = await getPronunciationUrls(word, language);

  for (const pronunciationUrl of pronunctiationUrls) {
    try {
      const response = await fetch(pronunciationUrl);
      const audioBuffer = await response.arrayBuffer();
      const filePath = join(TEMP_DIR, `${sanitizeWord(word)}-${language}.mp3`);
      await Bun.write(filePath, audioBuffer);
      return filePath;
    } catch (error) {
      console.error(
        `Error downloading pronunciation ${pronunciationUrl}: ${error}`,
      );
    }
  }
  return "";
}

async function getPronunciationUrls(word, language) {
  const html = await fetchWordHtml(word, language);
  const pronunciationUrls = extractPronunciationUrls(html);
  return pronunciationUrls;
}

async function extractPronunciationUrls(html) {
  const result = /var pronunciations = (\[(.+?)\];)/gs.exec(html);
  if (!result || result.length < 2) {
    return [];
  }
  const pronunciations = eval(result[1]);
  return pronunciations.map((pronunciation) => {
    const audioId = atob(pronunciation[4]);
    return toFullAudioUrl(audioId);
  });
}

function toFullAudioUrl(audioId) {
  return `https://audio12.forvo.com/mp3/${audioId}`;
}

async function fetchWordHtml(word, language) {
  const response = await fetch(`https://forvo.com/word/${word}/#${language}`, {
    headers: {
      accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "accept-language": "en-US,en;q=0.9",
      "cache-control": "no-cache",
      pragma: "no-cache",
      priority: "u=0, i",
      "sec-ch-ua": '"Not:A-Brand";v="24", "Chromium";v="134"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"macOS"',
      "sec-fetch-dest": "document",
      "sec-fetch-mode": "navigate",
      "sec-fetch-site": "same-origin",
      "sec-fetch-user": "?1",
      "sec-gpc": "1",
      "upgrade-insecure-requests": "1",
      cookie:
        "PHPSESSID=dkbo5vjbq43kgh18f5ed8pf123; cf_clearance=LQk4X3NM2ike1q_FWfMKO3UluYjOGB6dH8MmTzLTHSM-1743348671-1.2.1.1-Ij319UNfTEv02.wd71BDv3vQJa0i6aekF8R002F40unPKPr2PvKBGXBtj3k6wAYPxXF5_pabxHE6brGS7vm_GeyQ8itEh4YYfZBfZAoxN5wdo027u5ElYmOYNfKulxQ1pohXALGAmXCQZYsLBlHR8TVZSSxJHLFA4Cjjrgeo2SkrrxVahxfs_6dljdsj.bHpiQWrUNGQ5XNcdgZS1zwEcUOs9iZhxUUq_9DLGkZBsOoi_eeghwnKPKic1g1zju116a_MZFUlGAnNNeHPSX2oPxhoLrZD0VuQa13A_oUpn2Dd2LEnFePt64tq81wi9sKdFMBXR69x23RlZVyqA_yNFXdWBRcUxLJPltB5brcC6ZQ",
      Referer: `https://forvo.com/search/${word}/`,
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
    body: null,
    method: "GET",
  });

  return response.text();
}
