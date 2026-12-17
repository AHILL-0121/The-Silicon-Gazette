// Printed editions never change: render once, then serve from the cache.
// Today's edition stays on app/gazette/[date] (dynamic, generates on demand).
export { default, generateMetadata } from "@/app/gazette/[date]/(edition)/page";

export const revalidate = 86_400;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}
