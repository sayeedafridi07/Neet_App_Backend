import path from "node:path";

import * as cheerio from "cheerio";
import type { Element } from "domhandler";
import type ExcelJS from "exceljs";
import JSZip from "jszip";

// Excel stores pictures in two ways: floating over the cells, which exceljs
// reads, and "Place in Cell", which it does not (the cell reads as #VALUE!).
// Both are returned here by the address of the cell they belong to ("B2").
export type CellImages = Map<string, Buffer[]>;

const EMU_PER_PIXEL = 9525;
const EMU_PER_POINT = 12700;

const DEFAULT_COLUMN_WIDTH = 8.43;
const DEFAULT_ROW_HEIGHT = 15;

// A picture dropped by hand often starts just outside the cell it is meant for.
const PLACEMENT_SLACK = 6 * EMU_PER_PIXEL;

/* -------------------------------------------------------------------------- */
/* FLOATING IMAGES                                                            */
/* -------------------------------------------------------------------------- */

const columnSize = (sheet: ExcelJS.Worksheet, column: number) => {
  const width =
    sheet.getColumn(column).width ?? sheet.properties.defaultColWidth ?? DEFAULT_COLUMN_WIDTH;

  // Widths are in characters: about 7 pixels each, plus 5 of padding.
  return (width * 7 + 5) * EMU_PER_PIXEL;
};

const rowSize = (sheet: ExcelJS.Worksheet, row: number) =>
  (sheet.getRow(row).height ?? sheet.properties.defaultRowHeight ?? DEFAULT_ROW_HEIGHT) *
  EMU_PER_POINT;

// The picture belongs to the cell holding its top-left corner. Its other corner
// says little, as pictures are often larger than their cell.
const anchorCell = (sheet: ExcelJS.Worksheet, anchor: ExcelJS.Anchor) => {
  let row = anchor.nativeRow + 1;
  let column = anchor.nativeCol + 1;

  if (anchor.nativeRowOff + PLACEMENT_SLACK >= rowSize(sheet, row)) {
    row += 1;
  }

  if (anchor.nativeColOff + PLACEMENT_SLACK >= columnSize(sheet, column)) {
    column += 1;
  }

  // For merged cells this is the top-left cell, which holds the text.
  return sheet.getCell(row, column).master.address;
};

/* -------------------------------------------------------------------------- */
/* IMAGES PLACED IN CELLS                                                     */
/* -------------------------------------------------------------------------- */

const RICH_VALUE_REL = "xl/richData/richValueRel.xml";

// Namespace prefixes differ between writers, so elements are matched without.
const findAll = ($: cheerio.CheerioAPI, name: string, within?: Element) =>
  (within ? $(within).find("*") : $("*"))
    .toArray()
    .filter((node): node is Element => "name" in node && node.name.split(":").pop() === name);

const readXml = async (zip: JSZip, file: string) => {
  const xml = await zip.file(file)?.async("string");
  return xml === undefined ? null : cheerio.load(xml, { xml: true });
};

// Relationship id -> path of its target inside the file.
const readRels = async (zip: JSZip, file: string) => {
  const folder = path.posix.dirname(file);
  const $ = await readXml(zip, `${folder}/_rels/${path.posix.basename(file)}.rels`);
  const targets = new Map<string, string>();

  if ($) {
    for (const rel of findAll($, "Relationship")) {
      const target = rel.attribs.Target ?? "";

      targets.set(
        rel.attribs.Id ?? "",
        target.startsWith("/") ? target.slice(1) : path.posix.join(folder, target),
      );
    }
  }

  return targets;
};

// A cell's "vm" attribute leads to its picture through a chain of indexes:
// value metadata -> rich value -> relationship -> media file.
const readPlacedImages = async (zip: JSZip, images: CellImages) => {
  if (!zip.file(RICH_VALUE_REL)) {
    return;
  }

  const [workbook, metadata, values, structures, relList] = await Promise.all([
    readXml(zip, "xl/workbook.xml"),
    readXml(zip, "xl/metadata.xml"),
    readXml(zip, "xl/richData/rdrichvalue.xml"),
    readXml(zip, "xl/richData/rdrichvaluestructure.xml"),
    readXml(zip, RICH_VALUE_REL),
  ]);

  if (!workbook || !metadata || !values || !structures || !relList) {
    return;
  }

  const firstSheet = findAll(workbook, "sheet")[0];
  const sheetPath = (await readRels(zip, "xl/workbook.xml")).get(
    firstSheet?.attribs["r:id"] ?? "",
  );
  const sheet = sheetPath ? await readXml(zip, sheetPath) : null;

  if (!sheet) {
    return;
  }

  const richType =
    findAll(metadata, "metadataType").findIndex((node) => node.attribs.name === "XLRICHVALUE") + 1;
  const valueMetadata = findAll(metadata, "valueMetadata")[0];
  const cellMetadata = valueMetadata ? findAll(metadata, "bk", valueMetadata) : [];
  const richValueIndexes = findAll(metadata, "rvb").map((node) => Number(node.attribs.i));

  const richValues = findAll(values, "rv");
  // Which of a rich value's fields points at the picture; -1 for other kinds.
  const imageFields = findAll(structures, "s").map((node) =>
    findAll(structures, "k", node).findIndex(
      (key) => key.attribs.n === "_rvRel:LocalImageIdentifier",
    ),
  );

  const relIds = findAll(relList, "rel").map((node) => node.attribs["r:id"] ?? "");
  const targets = await readRels(zip, RICH_VALUE_REL);

  for (const cell of findAll(sheet, "c")) {
    const { r: address, vm } = cell.attribs;
    const block = vm ? cellMetadata[Number(vm) - 1] : undefined;

    if (!address || !block) {
      continue;
    }

    const record = findAll(metadata, "rc", block).find(
      (node) => Number(node.attribs.t) === richType,
    );
    const richValue = record && richValues[richValueIndexes[Number(record.attribs.v)] ?? -1];
    const field = richValue ? (imageFields[Number(richValue.attribs.s)] ?? -1) : -1;

    if (!richValue || field < 0) {
      continue;
    }

    const relIndex = Number(values(findAll(values, "v", richValue)[field]).text());
    const target = targets.get(relIds[relIndex] ?? "");
    const buffer = target ? await zip.file(target)?.async("nodebuffer") : undefined;

    if (buffer) {
      images.set(address, [...(images.get(address) ?? []), buffer]);
    }
  }
};

export const readCellImages = async (
  file: Buffer,
  workbook: ExcelJS.Workbook,
  sheet: ExcelJS.Worksheet,
): Promise<CellImages> => {
  const images: CellImages = new Map();

  await readPlacedImages(await JSZip.loadAsync(file), images);

  for (const { imageId, range } of sheet.getImages()) {
    const buffer = workbook.getImage(Number(imageId))?.buffer;

    if (buffer) {
      const address = anchorCell(sheet, range.tl);
      images.set(address, [...(images.get(address) ?? []), Buffer.from(buffer as ArrayBuffer)]);
    }
  }

  return images;
};
