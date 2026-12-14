import { useEffect } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { queryClient } from "./lib/queryClient";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { Dashboard } from "./pages/Dashboard";
import { Contacts } from "./pages/Contacts";
import { Events } from "./pages/Events";
import { Settings } from "./pages/Settings";
import { persistSession } from "./lib/config";
import OrgForm from "./pages/OrgForm";
import { Signup } from "./pages/Signup";
import { Login } from "./pages/Login";
import { ResetPassword } from "./pages/ResetPassword";
import { CreditCardPage } from "./pages/CreditCardPage";
import { ProviderSelection } from "./pages/ProviderSelection";
import { ProviderAuth } from "./pages/ProviderAuth";
import { InvoicePage } from "./pages/Invoice";
import { PurchaseOrderPage } from "./pages/PurchaseOrder";
import { QuotationPage } from "./pages/Quotation";
import { FinancialDashboard } from "./pages/FinancialDashboard";
import { AiAssistant } from "./pages/AiAssistant";
import { VotelHub } from "./pages/VotelHub";
import { Profile } from "./pages/Profile";
import { LyntellAiStudioWorkspace } from "./components/aistudio/LyntellAiStudioWorkspace";
import ProductList from "./pages/Products";
import { CrmDeals } from "./pages/CrmDeals";
import { PublicCustomerForm } from "./pages/PublicCustomerForm";
import { PublicDocumentView } from "./pages/PublicDocumentView";

function OAuthCallbackHandler() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get("token");
    const locationId = params.get("locationId");
    if (token && locationId) {
      persistSession(token, locationId);
      // Remove token from URL bar without reloading
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  return null;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <OAuthCallbackHandler />
        <Routes>
          {/* Public & Onboarding flow routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="/org-form" element={<OrgForm />} />
          <Route path="/credit" element={<CreditCardPage />} />
          <Route path="/provider-selection" element={<ProviderSelection />} />
          <Route path="/provider-auth" element={<ProviderAuth />} />
          <Route path="/form/:orgId" element={<PublicCustomerForm />} />
          <Route path="/form" element={<PublicCustomerForm />} />
          <Route path="/public/document/:docType/:token" element={<PublicDocumentView />} />

          {/* Protected Authenticated Dashboard routes */}
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="/finance" element={<FinancialDashboard />} />
              <Route path="/financial-dashboard" element={<FinancialDashboard />} />
              <Route path="/votel" element={<VotelHub />} />
              <Route path="/ai-assistant" element={<AiAssistant />} />
              <Route path="/copilot" element={<LyntellAiStudioWorkspace />} />
              <Route path="/crm" element={<CrmDeals />} />
              <Route path="/deals" element={<CrmDeals />} />
              <Route path="/contacts" element={<Contacts />} />
              <Route path="/products" element={<ProductList />} />
              <Route path="/inventory" element={<ProductList />} />
              <Route path="/events" element={<Events />} />
              <Route path="/invoices" element={<InvoicePage />} />
              <Route path="/purchase-orders" element={<PurchaseOrderPage />} />
              <Route path="/quotations" element={<QuotationPage />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/settings" element={<Settings />} />
            </Route>
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
