import "dotenv/config";
import prisma from "../config/prisma.js";
import { createApp } from "../modules/app/app.service.js";
import type { CreateAppData } from "../modules/app/app.schema.js";

// Must match the app variants in the mobile project; the slug (e.g. neet-gu)
// is generated from exam and language
const APPS: CreateAppData[] = [
  { name: "GemiNeet", exam: "NEET", language: "EN" },
  { name: "GemiNeet Gujarati", exam: "NEET", language: "GU" },
  { name: "GemiNeet Hindi", exam: "NEET", language: "HI" },
  { name: "GemiJEE", exam: "JEE", language: "EN" },
  { name: "GemiJEE Gujarati", exam: "JEE", language: "GU" },
  { name: "GemiJEE Hindi", exam: "JEE", language: "HI" },
];

const createApps = async () => {
  try {
    for (const data of APPS) {
      const { exam, language } = data;

      const existing = await prisma.app.findUnique({
        where: { exam_language: { exam, language } },
      });

      if (existing) {
        console.log(`${existing.slug} already exists`);
        continue;
      }

      const app = await createApp(data);
      console.log(`${app.slug} created (${app.name})`);
    }
  } catch (error) {
    console.error("Failed to create apps:", error);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
};

createApps();

// To run this script, you can use the following command in your terminal:
// npx tsx src/scripts/create-apps.ts
