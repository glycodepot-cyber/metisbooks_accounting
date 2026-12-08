import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pino from "pino";
import { env } from "../config/env.js";
import { prisma } from "../lib/prisma.js";
import { apiKeyService } from "./api-key.service.js";
import { votelClient } from "../integrations/votel/votel.client.js";
import { AppError } from "../middleware/error.middleware.js";
import type { ProductCreateInput, ProductStatus, ProductUpdateInput } from "../schemas/product.schema.js";

const logger = pino({ name: "product-service", level: env.LOG_LEVEL });

export interface ProductRecord {
  id: string;
  tenantId: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  stock: number;
  status: ProductStatus;
  description?: string | null;
  createdAt: string;
  updatedAt: string;
}

const DEFAULT_PRODUCTS: Omit<ProductRecord, "tenantId" | "updatedAt">[] = [
  { id: "prod-1", name: "Wireless Mouse", sku: "WM-001", category: "Electronics", price: 29.99, stock: 150, status: "active", description: "Ergonomic 2.4GHz wireless optical mouse", createdAt: "2024-01-15" },
  { id: "prod-2", name: "Mechanical Keyboard", sku: "MK-002", category: "Electronics", price: 89.99, stock: 75, status: "active", description: "RGB tactile mechanical keyboard", createdAt: "2024-02-20" },
  { id: "prod-3", name: "USB-C Hub", sku: "UH-003", category: "Accessories", price: 49.99, stock: 0, status: "out_of_stock", description: "7-in-1 USB-C multiport adapter with HDMI", createdAt: "2024-03-10" },
  { id: "prod-4", name: "Laptop Stand", sku: "LS-004", category: "Accessories", price: 39.99, stock: 200, status: "active", description: "Adjustable aluminum desk laptop stand", createdAt: "2024-01-05" },
  { id: "prod-5", name: 'Monitor 27"', sku: "MN-005", category: "Electronics", price: 299.99, stock: 30, status: "active", description: "27-inch 4K IPS UHD display", createdAt: "2024-04-01" },
  { id: "prod-6", name: "Webcam HD", sku: "WC-006", category: "Electronics", price: 69.99, stock: 0, status: "inactive", description: "1080p full HD webcam with dual microphones", createdAt: "2024-02-14" },
  { id: "prod-7", name: "Desk Lamp", sku: "DL-007", category: "Furniture", price: 24.99, stock: 120, status: "active", description: "Dimmable LED desk lamp with touch control", createdAt: "2024-03-22" },
  { id: "prod-8", name: "Office Chair", sku: "OC-008", category: "Furniture", price: 199.99, stock: 45, status: "active", description: "Mesh ergonomic office chair with lumbar support", createdAt: "2024-01-30" },
  { id: "prod-9", name: "Notebook Set", sku: "NS-009", category: "Stationery", price: 12.99, stock: 500, status: "active", description: "Hardcover ruled executive notebooks (pack of 3)", createdAt: "2024-04-11" },
  { id: "prod-10", name: "Pen Pack", sku: "PP-010", category: "Stationery", price: 8.99, stock: 0, status: "out_of_stock", description: "Smooth gel ink rollerball pens (12 pack)", createdAt: "2024-02-05" },
];

const LOCAL_STORE_PATH = path.resolve(process.cwd(), ".products_store.json");

function normalizeDateString(val: Date | string | undefined): string {
  if (!val) return new Date().toISOString().split("T")[0];
  const d = typeof val === "string" ? new Date(val) : val;
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toISOString().split("T")[0];
}

function normalizeStatus(stock: number, requestedStatus?: ProductStatus): ProductStatus {
  if (requestedStatus === "inactive") return "inactive";
  if (stock <= 0) return "out_of_stock";
  if (requestedStatus === "out_of_stock" && stock > 0) return "active";
  return requestedStatus ?? "active";
}

function toProductRecord(row: any): ProductRecord {
  return {
    id: String(row.id),
    tenantId: String(row.tenantId || "default-clinic"),
    name: String(row.name),
    sku: String(row.sku),
    category: String(row.category || "General"),
    price: Number(row.price ?? 0),
    stock: Number(row.stock ?? 0),
    status: (row.status as ProductStatus) || "active",
    description: row.description ?? null,
    createdAt: normalizeDateString(row.createdAt),
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function readLocalStore(tenantId: string): ProductRecord[] {
  try {
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      const raw = fs.readFileSync(LOCAL_STORE_PATH, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const tenantItems = parsed.filter((p) => !p.tenantId || p.tenantId === tenantId);
        if (tenantItems.length > 0 || parsed.length > 0) {
          return tenantItems.map(toProductRecord);
        }
      }
    }
  } catch (err: any) {
    logger.warn({ err: err.message }, "Failed to read local products store");
  }

  return [];
}

function writeLocalStore(tenantId: string, tenantProducts: ProductRecord[]): void {
  try {
    let allProducts: ProductRecord[] = [];
    if (fs.existsSync(LOCAL_STORE_PATH)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_PATH, "utf-8"));
        if (Array.isArray(parsed)) {
          allProducts = parsed.filter((p) => p.tenantId && p.tenantId !== tenantId);
        }
      } catch {
        // overwrite corrupted store
      }
    }
    fs.writeFileSync(LOCAL_STORE_PATH, JSON.stringify([...allProducts, ...tenantProducts], null, 2), "utf-8");
  } catch (err: any) {
    logger.warn({ err: err.message }, "Failed to write local products store");
  }
}

function getPrismaProductDelegate(): any | null {
  const delegate = (prisma as any).product;
  return delegate && typeof delegate.findMany === "function" ? delegate : null;
}

export const productService = {
  async listProducts(tenantId: string): Promise<ProductRecord[]> {
    const delegate = getPrismaProductDelegate();
    if (delegate) {
      try {
        const rows = await delegate.findMany({
          where: { tenantId },
          orderBy: { createdAt: "desc" },
        });
        const mapped = rows.map(toProductRecord);
        writeLocalStore(tenantId, mapped);
        return mapped;
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma products fetch unavailable, using local store fallback");
      }
    }

    return readLocalStore(tenantId);
  },

  async getProductById(tenantId: string, id: string): Promise<ProductRecord> {
    const delegate = getPrismaProductDelegate();
    if (delegate) {
      try {
        const row = await delegate.findFirst({ where: { id, tenantId } });
        if (row) return toProductRecord(row);
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma getProductById fallback");
      }
    }

    const items = readLocalStore(tenantId);
    const found = items.find((p) => p.id === id);
    if (!found) {
      throw new AppError(404, "Product not found", "PRODUCT_NOT_FOUND");
    }
    return found;
  },

  async createProduct(tenantId: string, input: ProductCreateInput): Promise<ProductRecord> {
    const status = normalizeStatus(input.stock, input.status);
    const delegate = getPrismaProductDelegate();

    if (delegate) {
      try {
        const existing = await delegate.findUnique({
          where: { tenantId_sku: { tenantId, sku: input.sku } },
        });
        if (existing) {
          throw new AppError(409, `A product with SKU "${input.sku}" already exists`, "DUPLICATE_SKU");
        }
        const created = await delegate.create({
          data: {
            tenantId,
            name: input.name,
            sku: input.sku,
            category: input.category || "General",
            price: input.price,
            stock: input.stock,
            status,
            description: input.description ?? null,
            ...(input.createdAt ? { createdAt: new Date(input.createdAt) } : {}),
          },
        });
        const record = toProductRecord(created);
        const current = readLocalStore(tenantId).filter((p) => p.sku.toLowerCase() !== record.sku.toLowerCase());
        writeLocalStore(tenantId, [record, ...current]);
        return record;
      } catch (err: any) {
        if (err instanceof AppError) throw err;
        logger.warn({ tenantId, err: err.message }, "Prisma createProduct fallback to local store");
      }
    }

    const items = readLocalStore(tenantId);
    if (items.some((p) => p.sku.toLowerCase() === input.sku.toLowerCase())) {
      throw new AppError(409, `A product with SKU "${input.sku}" already exists`, "DUPLICATE_SKU");
    }

    const now = new Date().toISOString();
    const record: ProductRecord = {
      id: `prod-${crypto.randomUUID().slice(0, 8)}`,
      tenantId,
      name: input.name,
      sku: input.sku,
      category: input.category || "General",
      price: Number(input.price),
      stock: Number(input.stock),
      status,
      description: input.description ?? null,
      createdAt: normalizeDateString(input.createdAt || now),
      updatedAt: now,
    };

    writeLocalStore(tenantId, [record, ...items]);
    return record;
  },

  async updateProduct(tenantId: string, id: string, input: ProductUpdateInput): Promise<ProductRecord> {
    const delegate = getPrismaProductDelegate();

    if (delegate) {
      try {
        const existing = await delegate.findFirst({ where: { id, tenantId } });
        if (existing) {
          if (input.sku && input.sku !== existing.sku) {
            const skuConflict = await delegate.findUnique({
              where: { tenantId_sku: { tenantId, sku: input.sku } },
            });
            if (skuConflict && skuConflict.id !== id) {
              throw new AppError(409, `A product with SKU "${input.sku}" already exists`, "DUPLICATE_SKU");
            }
          }

          const nextStock = input.stock !== undefined ? input.stock : existing.stock;
          const nextStatus = normalizeStatus(nextStock, (input.status ?? existing.status) as ProductStatus);

          const updated = await delegate.update({
            where: { id },
            data: {
              ...(input.name !== undefined ? { name: input.name } : {}),
              ...(input.sku !== undefined ? { sku: input.sku } : {}),
              ...(input.category !== undefined ? { category: input.category } : {}),
              ...(input.price !== undefined ? { price: input.price } : {}),
              ...(input.stock !== undefined ? { stock: input.stock } : {}),
              status: nextStatus,
              ...(input.description !== undefined ? { description: input.description } : {}),
            },
          });

          const record = toProductRecord(updated);
          const items = readLocalStore(tenantId);
          writeLocalStore(
            tenantId,
            items.map((p) => (p.id === id ? record : p))
          );
          return record;
        }
      } catch (err: any) {
        if (err instanceof AppError) throw err;
        logger.warn({ tenantId, id, err: err.message }, "Prisma updateProduct fallback to local store");
      }
    }

    const items = readLocalStore(tenantId);
    const idx = items.findIndex((p) => p.id === id);
    if (idx === -1) {
      throw new AppError(404, "Product not found", "PRODUCT_NOT_FOUND");
    }

    if (
      input.sku &&
      items.some((p, i) => i !== idx && p.sku.toLowerCase() === input.sku!.toLowerCase())
    ) {
      throw new AppError(409, `A product with SKU "${input.sku}" already exists`, "DUPLICATE_SKU");
    }

    const current = items[idx];
    const nextStock = input.stock !== undefined ? Number(input.stock) : current.stock;
    const nextStatus = normalizeStatus(nextStock, input.status ?? current.status);

    const updated: ProductRecord = {
      ...current,
      name: input.name ?? current.name,
      sku: input.sku ?? current.sku,
      category: input.category ?? current.category,
      price: input.price !== undefined ? Number(input.price) : current.price,
      stock: nextStock,
      status: nextStatus,
      description: input.description !== undefined ? input.description : current.description,
      updatedAt: new Date().toISOString(),
    };

    const nextItems = [...items];
    nextItems[idx] = updated;
    writeLocalStore(tenantId, nextItems);
    return updated;
  },

  async deleteProduct(tenantId: string, id: string): Promise<{ id: string; deleted: boolean }> {
    const delegate = getPrismaProductDelegate();
    let deletedInDb = false;

    if (delegate) {
      try {
        const existing = await delegate.findFirst({ where: { id, tenantId } });
        if (existing) {
          await delegate.delete({ where: { id } });
          deletedInDb = true;
        }
      } catch (err: any) {
        logger.warn({ tenantId, id, err: err.message }, "Prisma deleteProduct fallback to local store");
      }
    }

    const items = readLocalStore(tenantId);
    const filtered = items.filter((p) => p.id !== id);
    if (!deletedInDb && filtered.length === items.length) {
      throw new AppError(404, "Product not found", "PRODUCT_NOT_FOUND");
    }
    writeLocalStore(tenantId, filtered);
    return { id, deleted: true };
  },

  async bulkDeleteProducts(tenantId: string, ids: string[]): Promise<{ deletedCount: number; ids: string[] }> {
    const idSet = new Set(ids);
    const delegate = getPrismaProductDelegate();

    if (delegate) {
      try {
        await delegate.deleteMany({
          where: {
            tenantId,
            id: { in: ids },
          },
        });
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma bulkDeleteProducts fallback to local store");
      }
    }

    const items = readLocalStore(tenantId);
    const filtered = items.filter((p) => !idSet.has(p.id));
    const deletedCount = items.length - filtered.length;
    writeLocalStore(tenantId, filtered);

    return { deletedCount, ids };
  },

  async bulkImportProducts(tenantId: string, inputs: ProductCreateInput[]): Promise<{
    importedCount: number;
    updatedCount: number;
    products: ProductRecord[];
  }> {
    const delegate = getPrismaProductDelegate();
    let importedCount = 0;
    let updatedCount = 0;

    if (delegate) {
      try {
        for (const item of inputs) {
          const status = normalizeStatus(item.stock, item.status);
          const existing = await delegate.findUnique({
            where: { tenantId_sku: { tenantId, sku: item.sku } },
          });

          if (existing) {
            await delegate.update({
              where: { id: existing.id },
              data: {
                name: item.name,
                category: item.category || "General",
                price: item.price,
                stock: item.stock,
                status,
                ...(item.description !== undefined ? { description: item.description } : {}),
              },
            });
            updatedCount++;
          } else {
            await delegate.create({
              data: {
                tenantId,
                name: item.name,
                sku: item.sku,
                category: item.category || "General",
                price: item.price,
                stock: item.stock,
                status,
                description: item.description ?? null,
                ...(item.createdAt ? { createdAt: new Date(item.createdAt) } : {}),
              },
            });
            importedCount++;
          }
        }

        const all = await this.listProducts(tenantId);
        return { importedCount, updatedCount, products: all };
      } catch (err: any) {
        logger.warn({ tenantId, err: err.message }, "Prisma bulkImportProducts fallback to local store");
        importedCount = 0;
        updatedCount = 0;
      }
    }

    const items = readLocalStore(tenantId);
    const bySku = new Map<string, ProductRecord>();
    for (const item of items) {
      bySku.set(item.sku.toLowerCase(), item);
    }

    const newlyCreated: ProductRecord[] = [];
    const now = new Date().toISOString();

    for (const input of inputs) {
      const key = input.sku.toLowerCase();
      const status = normalizeStatus(input.stock, input.status);
      const existing = bySku.get(key);

      if (existing) {
        existing.name = input.name;
        existing.sku = input.sku;
        existing.category = input.category || "General";
        existing.price = Number(input.price);
        existing.stock = Number(input.stock);
        existing.status = status;
        if (input.description !== undefined) {
          existing.description = input.description;
        }
        existing.updatedAt = now;
        updatedCount++;
      } else {
        const created: ProductRecord = {
          id: `prod-${crypto.randomUUID().slice(0, 8)}`,
          tenantId,
          name: input.name,
          sku: input.sku,
          category: input.category || "General",
          price: Number(input.price),
          stock: Number(input.stock),
          status,
          description: input.description ?? null,
          createdAt: normalizeDateString(input.createdAt || now),
          updatedAt: now,
        };
        bySku.set(key, created);
        newlyCreated.push(created);
        importedCount++;
      }
    }

    const merged = [...newlyCreated, ...items];
    writeLocalStore(tenantId, merged);
    return { importedCount, updatedCount, products: merged };
  },

  async syncProductsFromVotel(tenantId: string): Promise<{
    syncedCount: number;
    importedCount: number;
    updatedCount: number;
    products: ProductRecord[];
  }> {
    const apiKey = await apiKeyService.getValidApiKey(tenantId);
    const remoteProducts = await votelClient.listProducts(apiKey);

    if (remoteProducts.length === 0) {
      const existing = await this.listProducts(tenantId);
      return {
        syncedCount: 0,
        importedCount: 0,
        updatedCount: 0,
        products: existing,
      };
    }

    const importRes = await this.bulkImportProducts(
      tenantId,
      remoteProducts.map((p) => ({
        name: p.name,
        sku: p.sku,
        category: p.category || "General",
        price: Number(p.price) || 0,
        stock: Number(p.stock ?? 100),
        status: p.status || "active",
        description: p.description || "",
        createdAt: p.createdAt,
      }))
    );

    return {
      syncedCount: remoteProducts.length,
      importedCount: importRes.importedCount,
      updatedCount: importRes.updatedCount,
      products: importRes.products,
    };
  },
};
