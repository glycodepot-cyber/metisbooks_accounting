/// <reference types="node" />
import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";

export interface LocalFileInput {
  originalname?: string;
  buffer: Buffer;
}

// Function to get file extension
const getFileExtension = (filename: string): string => {
  return path.extname(filename);
};

// Function to save file locally
export const saveLocally = async (file: LocalFileInput): Promise<string> => {
  const dirPath = path.resolve(process.cwd(), "views/assets");
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }

  const randomId = randomUUID();
  const fileExtension = getFileExtension(file?.originalname || "file.pdf");
  const imagePath = path.join(dirPath, `${randomId}${fileExtension}`);

  // Write the file to the specified path
  fs.writeFileSync(imagePath, file.buffer);

  // Return the path to the saved file
  return `/assets/${randomId}${fileExtension}`;
};
