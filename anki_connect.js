class AnkiConnect {
  constructor() {
    this.URL = "http://localhost:8765/";
    this.VERSION = 6;
  }

  async invoke(action, params = null) {
    const payload = {
      action: action,
      version: this.VERSION,
    };

    if (params) {
      payload.params = params;
    }

    const response = await fetch(this.URL, {
      method: "POST",
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (Object.keys(data).length !== 2) {
      throw new Error("response has an unexpected number of fields");
    }
    if (!("error" in data)) {
      throw new Error("response is missing required error field");
    }
    if (!("result" in data)) {
      throw new Error("response is missing required result field");
    }
    if (data.error !== null) {
      throw new Error(data.error);
    }

    return data.result;
  }

  async getDeckNames() {
    return await this.invoke("deckNames");
  }

  async storeMediaFile(srcFilePath, word) {
    const action = "storeMediaFile";
    const sanitizedWord = word.replace(/[^a-zA-Z0-9\s-]/g, "").trim();
    const ext = srcFilePath.substring(srcFilePath.lastIndexOf("."));
    const dst = `${sanitizedWord}${ext}`;

    const fileData = await Bun.file(srcFilePath).arrayBuffer();
    const base64Data = Buffer.from(fileData).toString("base64");

    const params = {
      filename: dst,
      data: base64Data,
    };

    await this.invoke(action, params);
    return dst;
  }

  static formatNotes(notes) {
    const htmlNotes = notes
      .trim()
      .split("\n")
      .map((note) =>
        note.replace(
          /[&<>"']/g,
          (char) =>
            ({
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            }[char]),
        ),
      )
      .join("<br>");

    return `<div>${htmlNotes}</div>`;
  }

  async addNote({
    deckName,
    word,
    imagePaths,
    notes,
    audioFilename,
    testSpelling,
  }) {
    const storedImages = await Promise.all(
      imagePaths.map((imagePath, i) =>
        this.storeMediaFile(imagePath, `${word}-${i}`),
      ),
    );

    const pictureField = storedImages
      .map((image) => `<img src="${image}">`)
      .join("");

    const formattedNotes = AnkiConnect.formatNotes(notes);

    let pronunciationField = "";

    if (audioFilename) {
      const storedAudioFilename = await this.storeMediaFile(
        audioFilename,
        word,
      );
      pronunciationField += `[sound:${storedAudioFilename}]`;
    }

    const params = {
      note: {
        deckName: deckName,
        modelName: "2. Picture Words", // You might want to make this configurable
        fields: {
          Word: word,
          Picture: pictureField,
          "Gender, Personal Connection, Extra Info (Back side)": formattedNotes,
          "Pronunciation (Recording and/or IPA)": pronunciationField,
          "Test Spelling? (y = yes, blank = no)": testSpelling ? "y" : "",
        },
        tags: [],
      },
    };

    return await this.invoke("addNote", params);
  }
}

export default AnkiConnect;
