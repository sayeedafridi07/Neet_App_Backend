import type { Prisma } from "../../generated/prisma/client.js";
import prisma from "../../config/prisma.js";
import { AppError } from "../../utils/app-error.js";
import type {
  CreateTicketData,
  GetTicketsQuery,
  UpdateTicketData,
} from "./support.schema.js";

export const createTicket = async (appId: string, userId: string, data: CreateTicketData) => {
  return prisma.supportTicket.create({
    data: {
      ...data,
      appId,
      userId,
    },
  });
};

export const getMyTickets = async (userId: string) => {
  return prisma.supportTicket.findMany({
    where: {
      userId,
    },
    orderBy: {
      createdAt: "desc",
    },
  });
};

export const getTickets = async (appId: string, {
  page,
  limit,
  category,
  status,
  search,
}: GetTicketsQuery) => {
  const skip = (page - 1) * limit;

  const where: Prisma.SupportTicketWhereInput = {
    appId,
    category,
    status,
    ...(search && {
      id: { contains: search, mode: "insensitive" },
    }),
  };

  const [tickets, total] = await Promise.all([
    prisma.supportTicket.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        createdAt: "desc",
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
      },
    }),

    prisma.supportTicket.count({
      where,
    }),
  ]);

  return {
    tickets,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const updateTicket = async (appId: string, id: string, data: UpdateTicketData) => {
  const ticket = await prisma.supportTicket.findUnique({
    where: {
      id,
      appId,
    },
  });

  if (!ticket) {
    throw new AppError(404, "Support ticket not found");
  }

  return prisma.supportTicket.update({
    where: {
      id,
      appId,
    },
    data: {
      status: data.status,
      ...(data.adminReply && {
        adminReply: data.adminReply,
        repliedAt: new Date(),
      }),
    },
  });
};
