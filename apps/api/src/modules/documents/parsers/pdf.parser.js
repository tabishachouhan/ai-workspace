import pdfParse from "pdf-parse";

export async function parsePdf(buffer) {
  const pages = [];

  const options = {
    pagerender: async (pageData) => {
      const textContent = await pageData.getTextContent({
        normalizeWhitespace: false,
        disableCombineTextItems: false,
      });

      let lastY = null;
      let text = "";
      for (const item of textContent.items) {
        if (lastY === item.transform[5] || lastY === null) {
          text += item.str;
        } else {
          text += "\n" + item.str;
        }
        lastY = item.transform[5];
      }

      pages.push({
        pageNumber: pages.length + 1,
        text: text.trim(),
      });

      return text;
    },
  };

  const result = await pdfParse(buffer, options);

  if (pages.length === 0 && result.text) {
    return [{ pageNumber: 1, text: result.text }];
  }

  return pages;
}
