import { Router } from "express";
import { requireAuth } from "../middleware/auth.middleware.js";
import {
  bulkDeleteProducts,
  bulkImportProducts,
  createProduct,
  deleteProduct,
  getProductById,
  listProducts,
  syncProductsFromVotel,
  updateProduct,
} from "../controllers/products.controller.js";

export const productsRouter = Router();

productsRouter.get("/", requireAuth, listProducts);
productsRouter.post("/sync", requireAuth, syncProductsFromVotel);
productsRouter.post("/bulk-import", requireAuth, bulkImportProducts);
productsRouter.post("/bulk-delete", requireAuth, bulkDeleteProducts);
productsRouter.get("/:id", requireAuth, getProductById);
productsRouter.post("/", requireAuth, createProduct);
productsRouter.put("/:id", requireAuth, updateProduct);
productsRouter.patch("/:id", requireAuth, updateProduct);
productsRouter.delete("/:id", requireAuth, deleteProduct);
