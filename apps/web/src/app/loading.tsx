import { PageLoader } from "@/components/ui/logo-loader";

// Shown while a page's server work streams in (route changes, first load of a dynamic page).
export default function Loading() {
  return <PageLoader />;
}
