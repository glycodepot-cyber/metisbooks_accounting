import { z } from "zod";

export const productStatusSchema = z.enum(["active", "inactive", "out_of_stock"]);

export const productCreateSchema = z.object({
  name: z.string().trim().min(1, "Product name is required").max(255),
  sku: z.string().trim().min(1, "SKU is required").max(100),
  category: z.string().trim().min(1, "Category is required").max(120).default("General"),
  price: z.coerce.number().min(0, "Price must be non-negative").default(0),
  stock: z.coerce.number().int().min(0, "Stock must be non-negative").default(0),
  status: productStatusSchema.optional(),
  description: z.string().trim().max(2000).optional(),
  createdAt: z.string().optional(),
});

export const productUpdateSchema = z.object({
  name: z.string().trim().min(1).max(255).optional(),
  sku: z.string().trim().min(1).max(100).optional(),
  category: z.string().trim().min(1).max(120).optional(),
  price: z.coerce.number().min(0).optional(),
  stock: z.coerce.number().int().min(0).optional(),
  status: productStatusSchema.optional(),
  description: z.string().trim().max(2000).nullable().optional(),
});

export const productBulkImportSchema = z.object({
  products: z.array(productCreateSchema).min(1, "At least one product is required"),
});

export const productBulkDeleteSchema = z.object({
  ids: z.array(z.string().min(1)).min(1, "At least one product ID is required"),
});

export type ProductStatus = z.infer<typeof productStatusSchema>;
export type ProductCreateInput = z.infer<typeof productCreateSchema>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
