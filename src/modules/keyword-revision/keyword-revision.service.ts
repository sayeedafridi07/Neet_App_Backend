import prisma from "../../config/prisma.js";

import { AppError } from "../../utils/app-error.js";

import { generateSlug } from "../../utils/slug.js";

import {
  getImageKey,
  getUploadUrl,
  removeUploadedFile,
  saveImageBuffer,
  type DocumentKind,
} from "../../config/multer.js";

import {
  parseKeywordRevisionsFromDocx,
  parseKeywordRevisionsFromXlsx,
} from "./keyword-revision.import.js";

import type {
  CreateKeywordRevisionData,
  UpdateKeywordRevisionData,
} from "./keyword-revision.schema.js";

type KeywordRevisionPatch = Omit<UpdateKeywordRevisionData, "removeImage"> & {
  slug?: string;
  imageKey?: string | null;
};

const formatKeywordRevision = (keywordRevision: any) => {
  const { imageKey, ...revision } = keywordRevision;

  return {
    ...revision,
    imageUrl: imageKey ? getUploadUrl(imageKey) : null,
  };
};

export const getKeywordRevisions = async (
  appId: string,
  page: number,
  limit: number,
  search?: string,
  chapterId?: string,
  classId?: string,
  subjectId?: string,
  isActive?: boolean,
) => {
  const skip = (page - 1) * limit;

  const where = {
    appId,
    ...(chapterId ? { chapterId } : {}),
    ...(classId || subjectId
      ? {
          chapter: {
            ...(classId ? { classId } : {}),
            ...(subjectId ? { subjectId } : {}),
          },
        }
      : {}),
    ...(isActive === undefined ? {} : { isActive }),

    ...(search
      ? {
          OR: [
            {
              title: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              description: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
            {
              pageReference: {
                contains: search,
                mode: "insensitive" as const,
              },
            },
          ],
        }
      : {}),
  };

  const [keywordRevisions, total] = await Promise.all([
    prisma.keywordRevision.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        order: "asc",
      },
    }),

    prisma.keywordRevision.count({
      where,
    }),
  ]);

  return {
    keywordRevisions: keywordRevisions.map(formatKeywordRevision),

    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getKeywordRevisionById = async (appId: string, id: string, activeOnly = false) => {
  const keywordRevision = await prisma.keywordRevision.findFirst({
    where: {
      id,
      appId,
      ...(activeOnly ? { isActive: true } : {}),
    },
  });

  if (!keywordRevision) {
    throw new AppError(404, "Keyword revision not found");
  }

  return formatKeywordRevision(keywordRevision);
};

export const createKeywordRevision = async (
  appId: string,
  data: CreateKeywordRevisionData,
  image?: Express.Multer.File,
) => {
  if (!data.title && !image) {
    throw new AppError(400, "Either a title or an image is required");
  }

  const imageKey = image ? getImageKey(image) : undefined;

  try {
    const chapter = await prisma.chapter.findUnique({
      where: {
        id: data.chapterId,
        appId,
      },
    });

    if (!chapter) {
      throw new AppError(404, "Chapter not found");
    }

    const slug = data.title ? generateSlug(data.title) : null;

    const existingRevision = slug
      ? await prisma.keywordRevision.findFirst({
          where: {
            chapterId: data.chapterId,
            slug,
          },
        })
      : null;

    if (existingRevision) {
      throw new AppError(
        409,
        "Keyword revision with this title already exists in this chapter",
      );
    }

    const keywordRevision =
      await prisma.keywordRevision.create({
        data: {
          appId,
          title: data.title,
          slug,
          description: data.description,
          pageReference: data.pageReference,
          imageKey,
          order: data.order,
          isActive: data.isActive,
          chapterId: data.chapterId,
        },
      });

    return formatKeywordRevision(keywordRevision);
  } catch (error) {
    if (imageKey) {
      await removeUploadedFile(imageKey);
    }

    throw error;
  }
};

export const updateKeywordRevision = async (
  appId: string,
  id: string,
  data: UpdateKeywordRevisionData,
  image?: Express.Multer.File,
) => {
  const newImageKey = image ? getImageKey(image) : undefined;

  if (!image && Object.keys(data).length === 0) {
    throw new AppError(400, "At least one field is required");
  }

  let updateSuccessful = false;

  try {
    const keywordRevision =
      await prisma.keywordRevision.findUnique({
        where: {
          id,
          appId,
        },
      });

    if (!keywordRevision) {
      throw new AppError(404, "Keyword revision not found");
    }

    const { removeImage, ...fields } = data;

    const patch: KeywordRevisionPatch = {
      ...fields,
    };

    if (data.title) {
      const slug = generateSlug(data.title);

      if (slug !== keywordRevision.slug) {
        const existingRevision =
          await prisma.keywordRevision.findFirst({
            where: {
              chapterId: keywordRevision.chapterId,
              slug,
              NOT: {
                id,
              },
            },
          });

        if (existingRevision) {
          throw new AppError(
            409,
            "Keyword revision with this title already exists in this chapter",
          );
        }
      }

      patch.slug = slug;
    }

    if (newImageKey) {
      patch.imageKey = newImageKey;
    } else if (removeImage) {
      patch.imageKey = null;
    }

    const finalTitle = patch.title ?? keywordRevision.title;
    const finalImageKey =
      patch.imageKey === undefined ? keywordRevision.imageKey : patch.imageKey;

    if (!finalTitle && !finalImageKey) {
      throw new AppError(400, "Either a title or an image is required");
    }

    const updated =
      await prisma.keywordRevision.update({
        where: {
          id,
          appId,
        },
        data: patch,
      });

    updateSuccessful = true;

    if (keywordRevision.imageKey && keywordRevision.imageKey !== updated.imageKey) {
      await removeUploadedFile(keywordRevision.imageKey);
    }

    return formatKeywordRevision(updated);
  } catch (error) {
    if (newImageKey && !updateSuccessful) {
      await removeUploadedFile(newImageKey);
    }

    throw error;
  }
};

export const toggleStatus = async (appId: string, id: string) => {
  const keywordRevision =
    await prisma.keywordRevision.findUnique({
      where: {
        id,
        appId,
      },
    });

  if (!keywordRevision) {
    throw new AppError(404, "Keyword revision not found");
  }

  const updated = await prisma.keywordRevision.update({
    where: {
      id,
      appId,
    },
    data: {
      isActive: !keywordRevision.isActive,
    },
  });

  return formatKeywordRevision(updated);
};

export const deleteKeywordRevision = async (
  appId: string,
  id: string,
) => {
  const keywordRevision =
    await prisma.keywordRevision.findUnique({
      where: {
        id,
        appId,
      },
    });

  if (!keywordRevision) {
    throw new AppError(
      404,
      "Keyword revision not found",
    );
  }

  await prisma.keywordRevision.delete({
    where: {
      id,
      appId,
    },
  });

  if (keywordRevision.imageKey) {
    await removeUploadedFile(keywordRevision.imageKey);
  }
};

// Student view: chapters of a class + subject, each with its active keyword revisions
export const getStudentKeywordRevisions = async (
  appId: string,
  classId: string,
  subjectId: string,
) => {
  const chapters = await prisma.chapter.findMany({
    where: {
      appId,
      classId,
      subjectId,
      keywordRevisions: {
        some: {
          isActive: true,
        },
      },
    },
    orderBy: {
      order: "asc",
    },
    select: {
      id: true,
      name: true,
      slug: true,
      order: true,
      keywordRevisions: {
        where: {
          isActive: true,
        },
        orderBy: {
          order: "asc",
        },
      },
    },
  });

  return chapters.map(({ keywordRevisions, ...chapter }) => ({
    ...chapter,
    keywordRevisions: keywordRevisions.map(formatKeywordRevision),
  }));
};

export const importKeywordRevisions = async (
  appId: string,
  chapterId: string,
  buffer: Buffer,
  kind: DocumentKind,
) => {
  const chapter = await prisma.chapter.findUnique({
    where: { id: chapterId, appId },
    select: { id: true },
  });

  if (!chapter) {
    throw new AppError(404, "Chapter not found");
  }

  let parsed;

  try {
    parsed =
      kind === "xlsx"
        ? await parseKeywordRevisionsFromXlsx(buffer)
        : await parseKeywordRevisionsFromDocx(buffer);
  } catch (error) {
    throw new AppError(
      400,
      `Could not read the ${kind === "xlsx" ? "spreadsheet" : "document"}. ${error instanceof Error ? error.message : ""}`.trim(),
    );
  }

  if (!parsed.length) {
    throw new AppError(
      400,
      kind === "xlsx"
        ? "No keywords found in the first sheet"
        : 'No keywords found. Start each keyword with "1." or "Key term:"',
    );
  }

  const total = parsed.length;
  const skipped: { index: number; preview: string; error: string }[] = [];

  const existing = await prisma.keywordRevision.findMany({
    where: { chapterId },
    select: { slug: true, order: true },
  });

  const usedSlugs = new Set(
    existing.flatMap((revision) => (revision.slug ? [revision.slug] : [])),
  );
  let nextOrder = Math.max(0, ...existing.map((revision) => revision.order)) + 1;

  const rows = [];

  for (const entry of parsed) {
    const preview = (entry.title || "(image)").slice(0, 80);

    if (entry.error) {
      skipped.push({ index: entry.index, preview, error: entry.error });
      continue;
    }

    // Image-only keywords have no title, so no slug to clash on.
    const slug = entry.title ? generateSlug(entry.title) : null;

    if (slug && usedSlugs.has(slug)) {
      skipped.push({
        index: entry.index,
        preview,
        error: `${kind === "xlsx" ? "Row" : "Paragraph"} ${entry.rowNumber}: keyword already exists in this chapter`,
      });
      continue;
    }

    if (slug) {
      usedSlugs.add(slug);
    }

    const order = entry.order ?? nextOrder;
    nextOrder = Math.max(nextOrder, order + 1);

    rows.push({
      appId,
      title: entry.title || null,
      slug,
      image: entry.image,
      description: entry.description,
      pageReference: entry.pageReference,
      order,
      chapterId,
    });
  }

  if (!rows.length) {
    throw new AppError(
      422,
      `None of the ${total} keyword(s) could be imported: ` +
        skipped.map((entry) => `#${entry.index} "${entry.preview}" - ${entry.error}`).join("; "),
    );
  }

  // Images are written only once the keywords are validated, and removed
  // again if the keywords cannot be saved.
  const savedKeys: string[] = [];
  let created;

  try {
    const data = [];

    for (const { image, ...row } of rows) {
      let imageKey: string | undefined;

      if (image) {
        imageKey = await saveImageBuffer(image.buffer, image.contentType);
        savedKeys.push(imageKey);
      }

      data.push({ ...row, imageKey });
    }

    created = await prisma.keywordRevision.createManyAndReturn({ data });
  } catch (error) {
    await Promise.all(savedKeys.map((key) => removeUploadedFile(key)));
    throw error;
  }

  return {
    total,
    imported: created.length,
    skipped,
    keywordRevisions: created.map(formatKeywordRevision),
  };
};

export const bulkUpdateStatus = async (appId: string, ids: string[], isActive: boolean) => {
  const { count } = await prisma.keywordRevision.updateMany({
    where: { appId, id: { in: ids } },
    data: { isActive },
  });

  if (count === 0) {
    throw new AppError(404, "No matching keyword revisions found");
  }

  return { updated: count, requested: ids.length, isActive };
};

export const bulkDeleteKeywordRevisions = async (appId: string, ids: string[]) => {
  const keywordRevisions = await prisma.keywordRevision.findMany({
    where: { appId, id: { in: ids } },
    select: { id: true, imageKey: true },
  });

  if (keywordRevisions.length === 0) {
    throw new AppError(404, "No matching keyword revisions found");
  }

  const { count } = await prisma.keywordRevision.deleteMany({
    where: { id: { in: keywordRevisions.map(({ id }) => id) } },
  });

  // Files are removed only after the rows are gone
  await Promise.all(
    keywordRevisions.flatMap(({ imageKey }) =>
      imageKey ? [removeUploadedFile(imageKey)] : [],
    ),
  );

  return { deleted: count, requested: ids.length };
};
