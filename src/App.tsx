import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import BottomNav from "@/components/BottomNav";
import FloatingSupport from "@/components/FloatingSupport";
import AnnouncementPopup from "@/components/AnnouncementPopup";
import HomePage from "./pages/HomePage";
import GamePage from "./pages/GamePage";
import AviatorPage from "./pages/AviatorPage";
import SpinPage from "./pages/SpinPage";
import GameHistoryPage from "./pages/GameHistoryPage";
import WalletPage from "./pages/WalletPage";
import PromotionPage from "./pages/PromotionPage";
import AccountPage from "./pages/AccountPage";
import AdminPage from "./pages/AdminPage";
import LoginPage from "./pages/LoginPage";
import RegisterPage from "./pages/RegisterPage";
import TransactionHistoryPage from "./pages/TransactionHistoryPage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center bg-background"><div className="font-display text-2xl gradient-gold-text animate-pulse">BX BET</div></div>;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
};

const AppLayout = ({ children }: { children: React.ReactNode }) => (
  <>
    {children}
    <BottomNav />
    <FloatingSupport />
    <AnnouncementPopup />
  </>
);

const AppRoutes = () => {
  const { user, loading } = useAuth();

  if (loading) return <div className="min-h-screen flex items-center justify-center bg-background"><div className="font-display text-2xl gradient-gold-text animate-pulse">BX BET</div></div>;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route path="/register" element={user ? <Navigate to="/" replace /> : <RegisterPage />} />
      <Route path="/" element={<ProtectedRoute><AppLayout><HomePage /></AppLayout></ProtectedRoute>} />
      <Route path="/game" element={<ProtectedRoute><AppLayout><GamePage /></AppLayout></ProtectedRoute>} />
      <Route path="/aviator" element={<ProtectedRoute><AppLayout><AviatorPage /></AppLayout></ProtectedRoute>} />
      <Route path="/spin" element={<ProtectedRoute><AppLayout><SpinPage /></AppLayout></ProtectedRoute>} />
      <Route path="/game-history" element={<ProtectedRoute><AppLayout><GameHistoryPage /></AppLayout></ProtectedRoute>} />
      <Route path="/wallet" element={<ProtectedRoute><AppLayout><WalletPage /></AppLayout></ProtectedRoute>} />
      <Route path="/transactions" element={<ProtectedRoute><AppLayout><TransactionHistoryPage /></AppLayout></ProtectedRoute>} />
      <Route path="/promotion" element={<ProtectedRoute><AppLayout><PromotionPage /></AppLayout></ProtectedRoute>} />
      <Route path="/account" element={<ProtectedRoute><AppLayout><AccountPage /></AppLayout></ProtectedRoute>} />
      <Route path="/admin" element={<ProtectedRoute><AdminPage /></ProtectedRoute>} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
