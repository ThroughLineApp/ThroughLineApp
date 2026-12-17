import "@/styles/globals.css";
import { useRouter } from "next/router";
import { AuthProvider, useAuth } from "../lib/auth";
import ZipBanner from "../components/ZipBanner";
import AuthModal from "../components/AuthModal";
import SeoHead, { ROUTE_SEO } from "../components/SeoHead";

function GlobalModals() {
  const { showAuthModal, setShowAuthModal } = useAuth();
  return showAuthModal ? (
    <AuthModal onDismiss={() => setShowAuthModal(false)} />
  ) : null;
}

function AppSeo() {
  const router = useRouter();
  const known = Boolean(ROUTE_SEO[router.pathname]);
  return (
    <SeoHead
      titleTag={known}
      descriptionTag={known}
    />
  );
}

export default function App({ Component, pageProps }) {
  return (
    <AuthProvider>
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; }
        ::-webkit-scrollbar { display: none; }
        * { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>
      <AppSeo />
      <GlobalModals />
      <Component {...pageProps} />
    </AuthProvider>
  );
}