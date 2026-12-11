import { SiteFooter } from "@/components/site/Footer";
import { CursorLabel } from "@/components/ui/CursorLabel";
import { NewsletterPopup } from "@/components/site/NewsletterPopup";

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-cream">
      <main className="flex flex-1 flex-col">{children}</main>
      <SiteFooter />
      <CursorLabel />
      <NewsletterPopup />
    </div>
  );
}
