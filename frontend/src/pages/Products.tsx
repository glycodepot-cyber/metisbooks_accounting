// Products.tsx
import React, { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import {
    Search,
    Upload,
    Download,
    Filter,
    Trash2,
    Pencil,
    Eye,
    Plus,
    X,
    ChevronLeft,
    ChevronRight,
    CheckCircle2,
    AlertCircle,
    Loader2,
    FileSpreadsheet,
    RefreshCw,
    Package,
} from 'lucide-react';
import {
    getProducts,
    createProduct,
    updateProduct,
    deleteProduct,
    bulkImportProducts,
    bulkDeleteProducts,
    syncProductsApi,
    type ProductCreatePayload,
} from '../lib/api';
import { Toast } from '../components/Toast';

// ============ Types ============
export interface Product {
    id: string;
    name: string;
    sku: string;
    category: string;
    price: number;
    stock: number;
    status: 'active' | 'inactive' | 'out_of_stock';
    description?: string | null;
    createdAt: string;
    updatedAt?: string;
}

interface Filters {
    search: string;
    categories: string[];
    statuses: string[];
    priceMin: string;
    priceMax: string;
}

interface ProductFormData {
    name: string;
    sku: string;
    category: string;
    customCategory: string;
    price: string;
    stock: string;
    status: Product['status'];
    description: string;
}

const INITIAL_FILTERS: Filters = {
    search: '',
    categories: [],
    statuses: [],
    priceMin: '',
    priceMax: '',
};

const INITIAL_FORM: ProductFormData = {
    name: '',
    sku: '',
    category: 'Electronics',
    customCategory: '',
    price: '',
    stock: '0',
    status: 'active',
    description: '',
};

// ============ Fallback Seed Data ============
const FALLBACK_PRODUCTS: Product[] = [
];

const DEFAULT_CATEGORIES = ['Electronics', 'Accessories', 'Furniture', 'Stationery'];
const STATUSES: Product['status'][] = ['active', 'inactive', 'out_of_stock'];
const CACHE_KEY = 'df_products_cache';

// ============ CSV Utilities ============
const PRODUCT_CSV_HEADERS = ['id', 'name', 'sku', 'category', 'price', 'stock', 'status', 'description', 'createdAt'];

const escapeCSV = (value: unknown): string => {
    const str = String(value ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
};

const productsToCSV = (products: Product[]): string => {
    const rows = products.map((p) =>
        PRODUCT_CSV_HEADERS.map((h) => escapeCSV(p[h as keyof Product])).join(',')
    );
    return [PRODUCT_CSV_HEADERS.join(','), ...rows].join('\n');
};

const parseCSVLine = (line: string): string[] => {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (inQuotes) {
            if (char === '"' && line[i + 1] === '"') { current += '"'; i++; }
            else if (char === '"') inQuotes = false;
            else current += char;
        } else if (char === '"') inQuotes = true;
        else if (char === ',') { result.push(current); current = ''; }
        else current += char;
    }
    result.push(current);
    return result;
};

const csvToProducts = (csv: string): { products: ProductCreatePayload[]; errors: string[] } => {
    const errors: string[] = [];
    const lines = csv.trim().split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return { products: [], errors: ['CSV file is empty or has no data rows'] };

    const headers = parseCSVLine(lines[0]).map((h) => h.trim().toLowerCase());
    const missing = ['name', 'sku', 'category', 'price'].filter((h) => !headers.includes(h));
    if (missing.length) {
        errors.push(`Missing required columns: ${missing.join(', ')}`);
        return { products: [], errors };
    }

    const products: ProductCreatePayload[] = [];
    for (let i = 1; i < lines.length; i++) {
        const values = parseCSVLine(lines[i]);
        const row: Record<string, string> = {};
        headers.forEach((h, idx) => { row[h] = (values[idx] ?? '').trim(); });

        if (!row.name || !row.sku) {
            errors.push(`Row ${i + 1}: name and sku are required`);
            continue;
        }

        const stock = Math.max(0, Number(row.stock) || 0);
        const rawStatus = row.status?.toLowerCase();
        const status: Product['status'] =
            rawStatus === 'inactive'
                ? 'inactive'
                : stock === 0
                    ? 'out_of_stock'
                    : rawStatus === 'out_of_stock'
                        ? 'out_of_stock'
                        : 'active';

        products.push({
            name: row.name,
            sku: row.sku,
            category: row.category || 'Uncategorized',
            price: Math.max(0, Number(row.price) || 0),
            stock,
            status,
            description: row.description || undefined,
            createdAt: row.createdat || new Date().toISOString().split('T')[0],
        });
    }
    return { products, errors };
};

// ============ Small UI Helpers ============
const StatusBadge: React.FC<{ status: Product['status'] }> = ({ status }) => {
    const styles = {
        active: 'bg-green-100 text-green-800',
        inactive: 'bg-gray-100 text-gray-700',
        out_of_stock: 'bg-red-100 text-red-800',
    };
    const labels = { active: 'Active', inactive: 'Inactive', out_of_stock: 'Out of Stock' };
    return (
        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${styles[status] || styles.active}`}>
            {labels[status] || status}
        </span>
    );
};

// ============ Component ============
const ProductList: React.FC = () => {
    const [products, setProducts] = useState<Product[]>(() => {
        try {
            const cached = localStorage.getItem(CACHE_KEY);
            if (cached) {
                const parsed = JSON.parse(cached);
                if (Array.isArray(parsed) && parsed.length > 0) return parsed;
            }
        } catch {
            // ignore
        }
        return FALLBACK_PRODUCTS;
    });
    const [filters, setFilters] = useState<Filters>(INITIAL_FILTERS);
    const [page, setPage] = useState(0);
    const [rowsPerPage, setRowsPerPage] = useState(10);
    const [selected, setSelected] = useState<string[]>([]);
    const [exportMenuOpen, setExportMenuOpen] = useState(false);

    // Loading & Toast state
    const [isFetching, setIsFetching] = useState(true);
    const [isMutating, setIsMutating] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

    // Import modal state
    const [importOpen, setImportOpen] = useState(false);
    const [importPreview, setImportPreview] = useState<ProductCreatePayload[]>([]);
    const [importErrors, setImportErrors] = useState<string[]>([]);
    const [importFileName, setImportFileName] = useState('');

    // Add / Edit / View modal state
    const [formModalOpen, setFormModalOpen] = useState(false);
    const [editingProduct, setEditingProduct] = useState<Product | null>(null);
    const [formData, setFormData] = useState<ProductFormData>(INITIAL_FORM);
    const [formError, setFormError] = useState<string | null>(null);
    const [viewingProduct, setViewingProduct] = useState<Product | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);

    const persistCache = useCallback((nextProducts: Product[]) => {
        setProducts(nextProducts);

    }, []);

    // ===== Fetch Products from Backend =====
    const loadProducts = useCallback(async (showNotification = false) => {
        setIsFetching(true);
        try {
            const remote = await getProducts();
            persistCache(remote);
            if (showNotification) {
                setToast({ message: `Synced ${remote.length} products from server`, type: 'success' });
            }
        } catch (err: any) {
            console.error('Failed to fetch products from API:', err);
            if (showNotification) {
                setToast({
                    message: err?.response?.data?.error || 'Could not reach products API, showing cached catalog',
                    type: 'error',
                });
            }
        } finally {
            setIsFetching(false);
        }
    }, [persistCache]);

    useEffect(() => {
        loadProducts(false);
    }, [loadProducts]);

    // Dynamic categories from default list + current products
    const availableCategories = useMemo(() => {
        const set = new Set<string>(DEFAULT_CATEGORIES);
        products.forEach((p) => {
            if (p.category?.trim()) set.add(p.category.trim());
        });
        return Array.from(set);
    }, [products]);

    // ===== Filtering =====
    const filteredProducts = useMemo(() => {
        const search = filters.search.toLowerCase().trim();
        return products.filter((p) => {
            if (search && !`${p.name} ${p.sku} ${p.category} ${p.description ?? ''}`.toLowerCase().includes(search)) return false;
            if (filters.categories.length && !filters.categories.includes(p.category)) return false;
            if (filters.statuses.length && !filters.statuses.includes(p.status)) return false;
            if (filters.priceMin && p.price < Number(filters.priceMin)) return false;
            if (filters.priceMax && p.price > Number(filters.priceMax)) return false;
            return true;
        });
    }, [products, filters]);

    const activeFilterCount = useMemo(() => {
        let c = 0;
        if (filters.search) c++;
        if (filters.categories.length) c++;
        if (filters.statuses.length) c++;
        if (filters.priceMin) c++;
        if (filters.priceMax) c++;
        return c;
    }, [filters]);

    const paginatedProducts = useMemo(() => {
        const start = page * rowsPerPage;
        return filteredProducts.slice(start, start + rowsPerPage);
    }, [filteredProducts, page, rowsPerPage]);

    const totalPages = Math.max(1, Math.ceil(filteredProducts.length / rowsPerPage));

    // ===== Handlers =====
    const updateFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
        setFilters((prev) => ({ ...prev, [key]: value }));
        setPage(0);
    };

    const toggleCategory = (c: string) => {
        updateFilter(
            'categories',
            filters.categories.includes(c)
                ? filters.categories.filter((x) => x !== c)
                : [...filters.categories, c]
        );
    };

    const toggleStatus = (s: string) => {
        updateFilter(
            'statuses',
            filters.statuses.includes(s)
                ? filters.statuses.filter((x) => x !== s)
                : [...filters.statuses, s]
        );
    };

    const clearFilters = () => {
        setFilters(INITIAL_FILTERS);
        setPage(0);
    };

    const toggleSelection = (id: string) => {
        setSelected((prev) => (prev.includes(id) ? prev.filter((s) => s !== id) : [...prev, id]));
    };

    const pageIds = paginatedProducts.map((p) => p.id);
    const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selected.includes(id));
    const someSelected = pageIds.some((id) => selected.includes(id)) && !allPageSelected;

    const toggleSelectAll = () => {
        setSelected((prev) =>
            allPageSelected ? prev.filter((id) => !pageIds.includes(id)) : [...new Set([...prev, ...pageIds])]
        );
    };

    // ===== Create / Edit Modal Handlers =====
    const [isSyncingCrm, setIsSyncingCrm] = useState(false);

    const handleSyncCrmProducts = async () => {
        setIsSyncingCrm(true);
        try {
            const res = await syncProductsApi();
            if (Array.isArray(res.products)) {
                persistCache(res.products);
            }
            if (res.syncedCount > 0) {
                setToast({
                    message: `Synced ${res.syncedCount} products (${res.importedCount} new, ${res.updatedCount} updated)`,
                    type: 'success',
                });
            } else {
                setToast({
                    message: 'No products returned from connected CRM.',
                    type: 'success',
                });
            }
        } catch {
            // If CRM isn't connected, fall back to refreshing from ERP DB
            await loadProducts(true);
        } finally {
            setIsSyncingCrm(false);
        }
    };

    const openCreateModal = () => {
        setEditingProduct(null);
        setFormData({
            ...INITIAL_FORM,
            category: availableCategories[0] || 'Electronics',
        });
        setFormError(null);
        setFormModalOpen(true);
    };

    const openEditModal = (product: Product) => {
        const isKnownCat = availableCategories.includes(product.category);
        setEditingProduct(product);
        setFormData({
            name: product.name,
            sku: product.sku,
            category: isKnownCat ? product.category : '__custom__',
            customCategory: isKnownCat ? '' : product.category,
            price: String(product.price),
            stock: String(product.stock),
            status: product.status,
            description: product.description || '',
        });
        setFormError(null);
        setFormModalOpen(true);
    };

    const closeFormModal = () => {
        if (isMutating) return;
        setFormModalOpen(false);
        setEditingProduct(null);
        setFormError(null);
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setFormError(null);

        const name = formData.name.trim();
        const sku = formData.sku.trim();
        const resolvedCategory =
            formData.category === '__custom__'
                ? formData.customCategory.trim()
                : formData.category.trim();
        const price = Number(formData.price);
        const stock = parseInt(formData.stock, 10);

        if (!name) {
            setFormError('Product name is required.');
            return;
        }
        if (!sku) {
            setFormError('SKU is required.');
            return;
        }
        if (!resolvedCategory) {
            setFormError('Category is required.');
            return;
        }
        if (Number.isNaN(price) || price < 0) {
            setFormError('Please enter a valid non-negative price.');
            return;
        }
        if (Number.isNaN(stock) || stock < 0) {
            setFormError('Please enter a valid non-negative stock quantity.');
            return;
        }

        const resolvedStatus: Product['status'] =
            formData.status === 'inactive'
                ? 'inactive'
                : stock === 0
                    ? 'out_of_stock'
                    : formData.status === 'out_of_stock'
                        ? 'active'
                        : formData.status;

        const payload: ProductCreatePayload = {
            name,
            sku,
            category: resolvedCategory,
            price,
            stock,
            status: resolvedStatus,
            description: formData.description.trim() || undefined,
        };

        setIsMutating(true);
        try {
            if (editingProduct) {
                const updated = await updateProduct(editingProduct.id, payload);
                persistCache(products.map((p) => (p.id === editingProduct.id ? updated : p)));
                setToast({ message: `Updated "${updated.name}"`, type: 'success' });
            } else {
                const created = await createProduct(payload);
                persistCache([created, ...products]);
                setToast({ message: `Added "${created.name}"`, type: 'success' });
            }
            setFormModalOpen(false);
            setEditingProduct(null);
        } catch (err: any) {
            const apiMessage =
                err?.response?.data?.error ||
                err?.response?.data?.issues?.[0]?.message ||
                err?.message ||
                'Failed to save product';
            setFormError(apiMessage);
        } finally {
            setIsMutating(false);
        }
    };

    // ===== Delete & Bulk Delete Handlers =====
    const handleDeleteProduct = async (product: Product) => {
        setIsMutating(true);
        try {
            await deleteProduct(product.id);
            persistCache(products.filter((x) => x.id !== product.id));
            setSelected((prev) => prev.filter((id) => id !== product.id));
            if (viewingProduct?.id === product.id) {
                setViewingProduct(null);
            }
            setToast({ message: `Deleted "${product.name}"`, type: 'success' });
        } catch (err: any) {
            setToast({
                message: err?.response?.data?.error || `Failed to delete "${product.name}"`,
                type: 'error',
            });
        } finally {
            setIsMutating(false);
        }
    };

    const handleBulkDelete = async () => {
        if (selected.length === 0) return;
        setIsMutating(true);
        try {
            const count = selected.length;
            await bulkDeleteProducts(selected);
            const idSet = new Set(selected);
            persistCache(products.filter((p) => !idSet.has(p.id)));
            setSelected([]);
            setToast({ message: `Deleted ${count} product(s)`, type: 'success' });
        } catch (err: any) {
            setToast({
                message: err?.response?.data?.error || 'Failed to delete selected products',
                type: 'error',
            });
        } finally {
            setIsMutating(false);
        }
    };

    // ===== Export =====
    const handleExport = (scope: 'all' | 'filtered' | 'selected') => {
        const data =
            scope === 'selected'
                ? products.filter((p) => selected.includes(p.id))
                : scope === 'filtered'
                    ? filteredProducts
                    : products;

        if (!data.length) {
            setToast({ message: 'No products to export', type: 'error' });
            setExportMenuOpen(false);
            return;
        }

        const csv = productsToCSV(data);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `products-${scope}-${new Date().toISOString().split('T')[0]}.csv`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        setExportMenuOpen(false);
    };

    // ===== Import =====
    const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setImportFileName(file.name);

        if (!file.name.toLowerCase().endsWith('.csv')) {
            setImportErrors(['Please select a valid .csv file']);
            setImportPreview([]);
            setImportOpen(true);
            e.target.value = '';
            return;
        }

        const reader = new FileReader();
        reader.onload = (evt) => {
            const text = evt.target?.result as string;
            const { products: parsed, errors } = csvToProducts(text);
            setImportPreview(parsed);
            setImportErrors(errors);
            setImportOpen(true);
        };
        reader.onerror = () => {
            setImportErrors(['Failed to read file']);
            setImportOpen(true);
        };
        reader.readAsText(file);
        e.target.value = '';
    }, []);

    const confirmImport = async () => {
        if (!importPreview.length) return;
        setIsMutating(true);
        try {
            const result = await bulkImportProducts(importPreview);
            persistCache(result.products);
            setToast({
                message: `Imported ${result.importedCount} new and updated ${result.updatedCount} existing product(s)`,
                type: 'success',
            });
            setImportOpen(false);
            setImportPreview([]);
            setImportErrors([]);
            setImportFileName('');
        } catch (err: any) {
            const apiMsg =
                err?.response?.data?.error ||
                err?.response?.data?.issues?.[0]?.message ||
                'Failed to import products to backend';
            setImportErrors((prev) => [...prev, apiMsg]);
        } finally {
            setIsMutating(false);
        }
    };

    const cancelImport = () => {
        if (isMutating) return;
        setImportOpen(false);
        setImportPreview([]);
        setImportErrors([]);
        setImportFileName('');
    };

    const handleDownloadTemplate = () => {
        const sample: Product[] = [
            {
                id: 'sample-id',
                name: 'Sample Product',
                sku: 'SKU-001',
                category: 'Electronics',
                price: 19.99,
                stock: 100,
                status: 'active',
                description: 'Optional product description',
                createdAt: new Date().toISOString().split('T')[0],
            },
        ];
        const csv = productsToCSV(sample);
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'product-import-template.csv';
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="min-h-screen bg-gray-50 p-6">
            {toast && (
                <Toast
                    message={toast.message}
                    type={toast.type}
                    onClose={() => setToast(null)}
                />
            )}

            {/* Header */}
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold text-gray-900">Products</h1>
                    <p className="text-sm text-gray-500">
                        {filteredProducts.length} of {products.length} products
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={handleSyncCrmProducts}
                        disabled={isSyncingCrm || isFetching}
                        className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        title="Sync products from CRM & database"
                    >
                        <RefreshCw size={16} className={isSyncingCrm || isFetching ? 'animate-spin' : ''} />
                        {isSyncingCrm || isFetching ? 'Syncing...' : 'Sync'}
                    </button>

                    <button
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                        <Upload size={16} /> Import
                    </button>
                    <input
                        ref={fileInputRef}
                        type="file"
                        accept=".csv"
                        className="hidden"
                        onChange={handleFileSelect}
                    />

                    <div className="relative">
                        <button
                            onClick={() => setExportMenuOpen((o) => !o)}
                            className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                        >
                            <Download size={16} /> Export
                        </button>
                        {exportMenuOpen && (
                            <>
                                <div className="fixed inset-0 z-10" onClick={() => setExportMenuOpen(false)} />
                                <div className="absolute right-0 z-20 mt-1 w-56 rounded-md border border-gray-200 bg-white py-1 shadow-lg">
                                    <button
                                        className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
                                        onClick={() => handleExport('all')}
                                    >
                                        Export All ({products.length})
                                    </button>
                                    <button
                                        className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
                                        onClick={() => handleExport('filtered')}
                                    >
                                        Export Filtered ({filteredProducts.length})
                                    </button>
                                    <button
                                        className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50 disabled:text-gray-400"
                                        onClick={() => handleExport('selected')}
                                        disabled={selected.length === 0}
                                    >
                                        Export Selected ({selected.length})
                                    </button>
                                </div>
                            </>
                        )}
                    </div>

                    <button
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700"
                    >
                        <Plus size={16} /> Add Product
                    </button>
                </div>
            </div>

            {/* Filters */}
            <div className="mb-4 rounded-lg border border-gray-200 bg-white p-4">
                <div className="mb-3 flex items-center gap-2">
                    <Filter size={16} className="text-gray-500" />
                    <span className="text-sm font-semibold text-gray-700">Filters</span>
                    {activeFilterCount > 0 && (
                        <>
                            <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                                {activeFilterCount} active
                            </span>
                            <button
                                onClick={clearFilters}
                                className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
                            >
                                <X size={14} /> Clear
                            </button>
                        </>
                    )}
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-5">
                    <div className="relative lg:col-span-2">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search by name, SKU, category..."
                            value={filters.search}
                            onChange={(e) => updateFilter('search', e.target.value)}
                            className="w-full rounded-md border border-gray-300 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                        />
                    </div>

                    <select
                        value={filters.priceMin}
                        onChange={(e) => updateFilter('priceMin', e.target.value)}
                        className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                        <option value="">Min Price</option>
                        {[10, 25, 50, 100, 200].map((v) => (
                            <option key={v} value={v}>${v}</option>
                        ))}
                    </select>

                    <select
                        value={filters.priceMax}
                        onChange={(e) => updateFilter('priceMax', e.target.value)}
                        className="rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                    >
                        <option value="">Max Price</option>
                        {[50, 100, 200, 500, 1000].map((v) => (
                            <option key={v} value={v}>${v}</option>
                        ))}
                    </select>

                    <div className="flex items-center gap-2">
                        {STATUSES.map((s) => (
                            <button
                                key={s}
                                onClick={() => toggleStatus(s)}
                                className={`rounded-full border px-2.5 py-1 text-xs font-medium capitalize transition ${filters.statuses.includes(s)
                                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                                    : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'
                                    }`}
                            >
                                {s.replace('_', ' ')}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Category chips */}
                <div className="mt-3 flex flex-wrap gap-2">
                    {availableCategories.map((c) => (
                        <button
                            key={c}
                            onClick={() => toggleCategory(c)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition ${filters.categories.includes(c)
                                ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                                : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'
                                }`}
                        >
                            {c}
                        </button>
                    ))}
                </div>
            </div>

            {/* Selection bar */}
            {selected.length > 0 && (
                <div className="mb-3 flex items-center justify-between rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
                    <span>{selected.length} product(s) selected</span>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={handleBulkDelete}
                            disabled={isMutating}
                            className="inline-flex items-center gap-1 rounded bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-50"
                        >
                            <Trash2 size={12} /> Delete Selected
                        </button>
                        <button
                            onClick={() => setSelected([])}
                            className="text-xs font-medium text-blue-700 hover:underline"
                        >
                            Clear selection
                        </button>
                    </div>
                </div>
            )}

            {/* Table */}
            <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="w-10 px-4 py-3">
                                    <input
                                        type="checkbox"
                                        checked={allPageSelected}
                                        ref={(el) => {
                                            if (el) el.indeterminate = someSelected;
                                        }}
                                        onChange={toggleSelectAll}
                                        className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                    />
                                </th>
                                <th className="px-4 py-3 text-left font-medium text-gray-600">Name</th>
                                <th className="px-4 py-3 text-left font-medium text-gray-600">SKU</th>
                                <th className="px-4 py-3 text-left font-medium text-gray-600">Category</th>
                                <th className="px-4 py-3 text-right font-medium text-gray-600">Price</th>
                                <th className="px-4 py-3 text-right font-medium text-gray-600">Stock</th>
                                <th className="px-4 py-3 text-left font-medium text-gray-600">Status</th>
                                <th className="px-4 py-3 text-right font-medium text-gray-600">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {isFetching && products.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-4 py-12 text-center text-gray-500">
                                        <Loader2 size={24} className="mx-auto mb-2 animate-spin text-indigo-600" />
                                        <p>Loading products...</p>
                                    </td>
                                </tr>
                            ) : paginatedProducts.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="px-4 py-12 text-center text-gray-500">
                                        <p>No products match your filters</p>
                                        <button onClick={clearFilters} className="mt-2 text-sm text-indigo-600 hover:underline">
                                            Clear filters
                                        </button>
                                    </td>
                                </tr>
                            ) : (
                                paginatedProducts.map((p) => {
                                    const isSelected = selected.includes(p.id);
                                    return (
                                        <tr key={p.id} className={isSelected ? 'bg-indigo-50' : 'hover:bg-gray-50'}>
                                            <td className="px-4 py-3">
                                                <input
                                                    type="checkbox"
                                                    checked={isSelected}
                                                    onChange={() => toggleSelection(p.id)}
                                                    className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
                                                />
                                            </td>
                                            <td className="px-4 py-3 font-medium text-gray-900">
                                                <div>{p.name}</div>
                                                {p.description && (
                                                    <div className="max-w-xs truncate text-xs font-normal text-gray-400">
                                                        {p.description}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-gray-600">{p.sku}</td>
                                            <td className="px-4 py-3 text-gray-600">{p.category}</td>
                                            <td className="px-4 py-3 text-right text-gray-900">${Number(p.price).toFixed(2)}</td>
                                            <td className="px-4 py-3 text-right text-gray-900">{p.stock}</td>
                                            <td className="px-4 py-3"><StatusBadge status={p.status} /></td>
                                            <td className="px-4 py-3">
                                                <div className="flex justify-end gap-1">
                                                    <button
                                                        onClick={() => setViewingProduct(p)}
                                                        className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                                                        title="View"
                                                    >
                                                        <Eye size={16} />
                                                    </button>
                                                    <button
                                                        onClick={() => openEditModal(p)}
                                                        className="rounded p-1.5 text-gray-500 hover:bg-gray-100 hover:text-gray-700"
                                                        title="Edit"
                                                    >
                                                        <Pencil size={16} />
                                                    </button>
                                                    <button
                                                        className="rounded p-1.5 text-red-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                                                        title="Delete"
                                                        disabled={isMutating}
                                                        onClick={() => handleDeleteProduct(p)}
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-200 px-4 py-3 text-sm">
                    <div className="flex items-center gap-2 text-gray-600">
                        <span>Rows per page:</span>
                        <select
                            value={rowsPerPage}
                            onChange={(e) => {
                                setRowsPerPage(parseInt(e.target.value, 10));
                                setPage(0);
                            }}
                            className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-indigo-500 focus:outline-none"
                        >
                            {[5, 10, 25, 50].map((n) => (
                                <option key={n} value={n}>{n}</option>
                            ))}
                        </select>
                        <span className="ml-3 text-gray-500">
                            {filteredProducts.length === 0
                                ? '0'
                                : `${page * rowsPerPage + 1}–${Math.min(
                                    (page + 1) * rowsPerPage,
                                    filteredProducts.length
                                )}`}{' '}
                            of {filteredProducts.length}
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => setPage((p) => Math.max(0, p - 1))}
                            disabled={page === 0}
                            className="rounded border border-gray-300 p-1.5 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                        >
                            <ChevronLeft size={16} />
                        </button>
                        <span className="px-2 text-gray-700">
                            Page {page + 1} of {totalPages}
                        </span>
                        <button
                            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                            disabled={page >= totalPages - 1}
                            className="rounded border border-gray-300 p-1.5 text-gray-600 hover:bg-gray-50 disabled:opacity-40"
                        >
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            </div>

            {/* Add / Edit Product Modal */}
            {formModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                    <div className="w-full max-w-lg rounded-lg bg-white shadow-xl">
                        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3.5">
                            <h2 className="text-lg font-semibold text-gray-900">
                                {editingProduct ? 'Edit Product' : 'Add New Product'}
                            </h2>
                            <button
                                onClick={closeFormModal}
                                className="rounded p-1 text-gray-500 hover:bg-gray-100"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <form onSubmit={handleFormSubmit} className="space-y-4 px-5 py-4">
                            {formError && (
                                <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                                    <AlertCircle size={16} className="shrink-0" />
                                    <span>{formError}</span>
                                </div>
                            )}

                            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="sm:col-span-2">
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Product Name *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.name}
                                        onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                                        placeholder="e.g. Wireless Ergonomic Mouse"
                                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                        SKU *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={formData.sku}
                                        onChange={(e) => setFormData((prev) => ({ ...prev, sku: e.target.value }))}
                                        placeholder="e.g. WM-101"
                                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Category *
                                    </label>
                                    <select
                                        value={formData.category}
                                        onChange={(e) => setFormData((prev) => ({ ...prev, category: e.target.value }))}
                                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    >
                                        {availableCategories.map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                        <option value="__custom__">+ Custom Category...</option>
                                    </select>
                                </div>

                                {formData.category === '__custom__' && (
                                    <div className="sm:col-span-2">
                                        <label className="mb-1 block text-xs font-medium text-gray-700">
                                            Custom Category Name *
                                        </label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.customCategory}
                                            onChange={(e) => setFormData((prev) => ({ ...prev, customCategory: e.target.value }))}
                                            placeholder="Enter category name"
                                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                        />
                                    </div>
                                )}

                                <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Price (USD) *
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        required
                                        value={formData.price}
                                        onChange={(e) => setFormData((prev) => ({ ...prev, price: e.target.value }))}
                                        placeholder="0.00"
                                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Stock Quantity *
                                    </label>
                                    <input
                                        type="number"
                                        step="1"
                                        min="0"
                                        required
                                        value={formData.stock}
                                        onChange={(e) => setFormData((prev) => ({ ...prev, stock: e.target.value }))}
                                        placeholder="0"
                                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                </div>

                                <div className="sm:col-span-2">
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Status
                                    </label>
                                    <select
                                        value={formData.status}
                                        onChange={(e) =>
                                            setFormData((prev) => ({
                                                ...prev,
                                                status: e.target.value as Product['status'],
                                            }))
                                        }
                                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    >
                                        <option value="active">Active</option>
                                        <option value="inactive">Inactive</option>
                                        <option value="out_of_stock">Out of Stock</option>
                                    </select>
                                </div>

                                <div className="sm:col-span-2">
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Description
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={formData.description}
                                        onChange={(e) => setFormData((prev) => ({ ...prev, description: e.target.value }))}
                                        placeholder="Optional product details or specifications..."
                                        className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 border-t border-gray-200 pt-3">
                                <button
                                    type="button"
                                    onClick={closeFormModal}
                                    disabled={isMutating}
                                    className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isMutating}
                                    className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                                >
                                    {isMutating && <Loader2 size={14} className="animate-spin" />}
                                    {editingProduct ? 'Save Changes' : 'Create Product'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* View Product Details Modal */}
            {viewingProduct && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                    <div className="w-full max-w-md rounded-lg bg-white shadow-xl">
                        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3.5">
                            <div className="flex items-center gap-2">
                                <Package size={18} className="text-indigo-600" />
                                <h2 className="text-lg font-semibold text-gray-900">Product Details</h2>
                            </div>
                            <button
                                onClick={() => setViewingProduct(null)}
                                className="rounded p-1 text-gray-500 hover:bg-gray-100"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="space-y-3 px-5 py-4 text-sm">
                            <div className="flex items-start justify-between">
                                <div>
                                    <h3 className="text-base font-semibold text-gray-900">{viewingProduct.name}</h3>
                                    <p className="text-xs text-gray-500">SKU: {viewingProduct.sku}</p>
                                </div>
                                <StatusBadge status={viewingProduct.status} />
                            </div>

                            {viewingProduct.description && (
                                <p className="rounded-md bg-gray-50 p-3 text-xs text-gray-600">
                                    {viewingProduct.description}
                                </p>
                            )}

                            <div className="grid grid-cols-2 gap-3 rounded-lg border border-gray-100 bg-gray-50/60 p-3">
                                <div>
                                    <span className="text-xs text-gray-500">Category</span>
                                    <p className="font-medium text-gray-900">{viewingProduct.category}</p>
                                </div>
                                <div>
                                    <span className="text-xs text-gray-500">Unit Price</span>
                                    <p className="font-medium text-gray-900">${Number(viewingProduct.price).toFixed(2)}</p>
                                </div>
                                <div>
                                    <span className="text-xs text-gray-500">In Stock</span>
                                    <p className="font-medium text-gray-900">{viewingProduct.stock} units</p>
                                </div>
                                <div>
                                    <span className="text-xs text-gray-500">Inventory Value</span>
                                    <p className="font-medium text-gray-900">
                                        ${(Number(viewingProduct.price) * Number(viewingProduct.stock)).toFixed(2)}
                                    </p>
                                </div>
                                <div>
                                    <span className="text-xs text-gray-500">Created Date</span>
                                    <p className="font-medium text-gray-900">{viewingProduct.createdAt}</p>
                                </div>
                                <div>
                                    <span className="text-xs text-gray-500">Product ID</span>
                                    <p className="truncate font-mono text-xs text-gray-700">{viewingProduct.id}</p>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-between border-t border-gray-200 px-5 py-3">
                            <button
                                onClick={() => handleDeleteProduct(viewingProduct)}
                                disabled={isMutating}
                                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                            >
                                <Trash2 size={14} /> Delete
                            </button>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => {
                                        const target = viewingProduct;
                                        setViewingProduct(null);
                                        openEditModal(target);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                                >
                                    <Pencil size={14} /> Edit
                                </button>
                                <button
                                    onClick={() => setViewingProduct(null)}
                                    className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Import Preview Modal */}
            {importOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
                    <div className="w-full max-w-3xl rounded-lg bg-white shadow-xl">
                        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
                            <h2 className="text-lg font-semibold text-gray-900">Import Products from CSV</h2>
                            <button
                                onClick={cancelImport}
                                className="rounded p-1 text-gray-500 hover:bg-gray-100"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="max-h-[70vh] overflow-y-auto px-5 py-4">
                            <div className="mb-3 flex flex-wrap items-center gap-2 rounded border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
                                <FileSpreadsheet size={16} />
                                <span>File: <strong>{importFileName}</strong></span>
                                <button
                                    onClick={handleDownloadTemplate}
                                    className="ml-auto text-xs font-medium text-blue-700 hover:underline"
                                >
                                    Download Template
                                </button>
                            </div>

                            {importErrors.length > 0 && (
                                <div className="mb-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                                    <div className="mb-1 flex items-center gap-1 font-medium">
                                        <AlertCircle size={14} /> {importErrors.length} error(s)
                                    </div>
                                    <ul className="list-inside list-disc space-y-0.5 text-xs">
                                        {importErrors.map((e, i) => <li key={i}>{e}</li>)}
                                    </ul>
                                </div>
                            )}

                            {importPreview.length > 0 && (
                                <>
                                    <p className="mb-2 flex items-center gap-1 text-sm font-medium text-green-700">
                                        <CheckCircle2 size={14} /> Preview ({importPreview.length} valid rows)
                                    </p>
                                    <div className="overflow-x-auto rounded border border-gray-200">
                                        <table className="min-w-full text-xs">
                                            <thead className="bg-gray-50">
                                                <tr>
                                                    <th className="px-3 py-2 text-left font-medium text-gray-600">Name</th>
                                                    <th className="px-3 py-2 text-left font-medium text-gray-600">SKU</th>
                                                    <th className="px-3 py-2 text-left font-medium text-gray-600">Category</th>
                                                    <th className="px-3 py-2 text-right font-medium text-gray-600">Price</th>
                                                    <th className="px-3 py-2 text-right font-medium text-gray-600">Stock</th>
                                                    <th className="px-3 py-2 text-left font-medium text-gray-600">Status</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                                {importPreview.slice(0, 20).map((p, i) => (
                                                    <tr key={i}>
                                                        <td className="px-3 py-1.5 text-gray-900">{p.name}</td>
                                                        <td className="px-3 py-1.5 text-gray-600">{p.sku}</td>
                                                        <td className="px-3 py-1.5 text-gray-600">{p.category}</td>
                                                        <td className="px-3 py-1.5 text-right text-gray-900">
                                                            ${(p.price ?? 0).toFixed(2)}
                                                        </td>
                                                        <td className="px-3 py-1.5 text-right text-gray-900">{p.stock}</td>
                                                        <td className="px-3 py-1.5 text-gray-600">{p.status}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                    {importPreview.length > 20 && (
                                        <p className="mt-2 text-xs text-gray-500">
                                            Showing first 20 of {importPreview.length} rows
                                        </p>
                                    )}
                                </>
                            )}
                        </div>

                        <div className="flex justify-end gap-2 border-t border-gray-200 px-5 py-3">
                            <button
                                onClick={cancelImport}
                                disabled={isMutating}
                                className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                onClick={confirmImport}
                                disabled={!importPreview.length || isMutating}
                                className="inline-flex items-center gap-2 rounded-md bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                            >
                                {isMutating && <Loader2 size={14} className="animate-spin" />}
                                {isMutating ? 'Importing...' : `Import ${importPreview.length} Products`}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ProductList;
