import * as cheerio from "cheerio";
import ExcelJS from "exceljs";
import mammoth from "mammoth";

import { isSupportedImage } from "../../config/multer.js";
import { detectImageType, type DocImage } from "../quiz/quiz.import.js";

export type ParsedKeywordRevision = {
  index: number;
  // Row number in a sheet, paragraph number in a document
  rowNumber: number;
  title: string;
  image?: DocImage;
  description?: string;
  pageReference?: string;
  order?: number;
  error?: string;
};

// Header names are matched loosely ("Sort Order", "sort_order", "SortOrder").
const normalizeHeader = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "");

const cellText = (cell: ExcelJS.Cell) => {
  const value = cell.value;

  if (value && typeof value === "object" && "richText" in value) {
    return value.richText.map((run) => run.text).join("").trim();
  }

  return (cell.text ?? "").trim();
};

const findColumn = (columns: Map<string, number>, ...names: string[]) =>
  names.map((name) => columns.get(name)).find((column) => column !== undefined);

const parsePositiveInt = (value: string) => {
  if (!value) {
    return undefined;
  }

  const number = Number(value);

  return Number.isInteger(number) && number >= 1 ? number : null;
};

// One keyword per row: "Key terms" becomes the title, "Explanation"
// the description and "NCERT reference" (e.g. "NCERT 11 | PG. 10 | LINE. 1")
// the page reference, stored as plain text. An optional "Order" column is
// honoured.
export const parseKeywordRevisionsFromXlsx = async (
  buffer: Buffer,
): Promise<ParsedKeywordRevision[]> => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  const sheet = workbook.worksheets[0];

  if (!sheet) {
    return [];
  }

  const columns = new Map<string, number>();

  sheet.getRow(1).eachCell((cell, column) => {
    columns.set(normalizeHeader(cellText(cell)), column);
  });

  const titleColumn = findColumn(columns, "keyterms", "keyterm", "keyword", "keywords", "title");

  if (!titleColumn) {
    throw new Error('The first row must have a "Key terms" column');
  }

  const descriptionColumn = findColumn(columns, "explanation", "description");
  const pageReferenceColumn = findColumn(
    columns,
    "ncertreference",
    "pagereference",
    "pagenumber",
    "page",
  );
  const orderColumn = findColumn(columns, "order", "sortorder");

  const results: ParsedKeywordRevision[] = [];

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
    const row = sheet.getRow(rowNumber);
    const read = (column?: number) => (column ? cellText(row.getCell(column)) : "");

    const title = read(titleColumn);
    const description = read(descriptionColumn) || undefined;

    // Blank rows are skipped rather than reported.
    if (!title && !description) {
      continue;
    }

    const entry: ParsedKeywordRevision = {
      index: results.length + 1,
      rowNumber,
      title,
      description,
      pageReference: read(pageReferenceColumn) || undefined,
    };

    const order = parsePositiveInt(read(orderColumn));

    if (!title) {
      entry.error = `Row ${rowNumber}: keyword is required`;
    } else if (order === null) {
      entry.error = `Row ${rowNumber}: order must be a positive whole number`;
    } else {
      entry.order = order;
    }

    results.push(entry);
  }

  return results;
};

/* -------------------------------------------------------------------------- */
/* WORD DOCUMENTS                                                             */
/* -------------------------------------------------------------------------- */

const DOC_PATTERNS = {
  // "1. Mitochondria", "1) Mitochondria", "Key term: Mitochondria", "Keyword 1:"
  keyword: /^(?:(?:Key\s*terms?|Keyword)\s*\d*\s*[:.\-–]|\d+[.:)](?:\s+|$))\s*(.*)$/is,
  explanation: /^(?:Explanation|Exp|Description|Meaning)\s*[:.\-–]\s*(.*)$/is,
  // "Ref: NCERT 11 | PG. 10", "Page: ...", or a line starting with "NCERT 11"
  pageReference:
    /^(?:(?:NCERT\s+)?Ref(?:erence)?|Page(?:\s*(?:No|Number|Reference))?)\s*[:.\-–]\s*(.*)$/is,
  ncertLine: /^(NCERT\b.*)$/is,
  order: /^(?:Order|Sort\s*Order)\s*[:.\-–]\s*(.*)$/is,
};

type DocDraft = {
  paragraph: number;
  title: string;
  explanation: string[];
  pageReference?: string;
  order: string;
  images: number[];
};

// Each keyword starts at a numbered, "Key term:" or "Keyword:" line, followed by an
// optional "Explanation:" (which may run over several lines), a
// "Ref:"/"Page:"/"NCERT ..." line, an optional "Order:" line and an optional
// image. A keyword line may be left empty when the image is the keyword.
export const parseKeywordRevisionsFromDocx = async (
  buffer: Buffer,
): Promise<ParsedKeywordRevision[]> => {
  const images: DocImage[] = [];

  const { value: html } = await mammoth.convertToHtml(
    { buffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const imageBuffer = await image.readAsBuffer();

        images.push({
          buffer: imageBuffer,
          contentType: detectImageType(imageBuffer) ?? image.contentType,
        });

        return { src: `docx-image:${images.length - 1}` };
      }),
    },
  );

  const $ = cheerio.load(html);
  const drafts: DocDraft[] = [];
  let current: DocDraft | null = null;
  let section: "keyword" | "explanation" | "other" = "keyword";
  let paragraph = 0;

  $("p, li, h1, h2, h3, h4, h5, h6, td").each((_, element) => {
    // Table cells hold their own paragraphs; read those instead.
    if (element.type === "tag" && element.name === "td" && $(element).find("p").length) {
      return;
    }

    paragraph += 1;

    const blockImages = $(element)
      .find("img")
      .toArray()
      .map((img) => $(img).attr("src")?.match(/^docx-image:(\d+)$/)?.[1])
      .filter((index): index is string => index !== undefined)
      .map(Number);

    const line = $(element).text().replace(/[ \t\u00a0]+/g, " ").trim();

    const keywordMatch = line.match(DOC_PATTERNS.keyword);

    if (keywordMatch) {
      current = {
        paragraph,
        title: keywordMatch[1]!.trim(),
        explanation: [],
        order: "",
        images: [...blockImages],
      };
      drafts.push(current);
      section = "keyword";
      return;
    }

    if (!current) {
      return;
    }

    current.images.push(...blockImages);

    if (!line) {
      return;
    }

    const explanationMatch = line.match(DOC_PATTERNS.explanation);
    const referenceMatch =
      line.match(DOC_PATTERNS.pageReference) ?? line.match(DOC_PATTERNS.ncertLine);
    const orderMatch = line.match(DOC_PATTERNS.order);

    if (explanationMatch) {
      current.explanation.push(explanationMatch[1]!);
      section = "explanation";
    } else if (referenceMatch) {
      current.pageReference = referenceMatch[1]!.trim();
      section = "other";
    } else if (orderMatch) {
      current.order = orderMatch[1]!.trim();
      section = "other";
    } else if (section === "keyword" && !current.title) {
      current.title = line;
    } else {
      // Unlabelled text continues the explanation.
      current.explanation.push(line);
      section = "explanation";
    }
  });

  return drafts.map((draft, i) => {
    const description =
      draft.explanation.map((line) => line.trim()).filter(Boolean).join("\n\n") || undefined;

    // A keyword stores one image, so the first usable one is kept.
    const image = draft.images
      .map((index) => images[index]!)
      .find((entry) => isSupportedImage(entry.contentType, entry.buffer.length));

    const entry: ParsedKeywordRevision = {
      index: i + 1,
      rowNumber: draft.paragraph,
      title: draft.title,
      description,
      pageReference: draft.pageReference || undefined,
      image,
    };

    const order = parsePositiveInt(draft.order);

    if (!draft.title && !image) {
      entry.error = `Keyword #${i + 1}: needs a keyword or an image`;
    } else if (order === null) {
      entry.error = `Keyword #${i + 1}: order must be a positive whole number`;
    } else {
      entry.order = order;
    }

    return entry;
  });
};
