// Cached (ISR) twin of the story page, for printed past editions.
export { default, generateMetadata } from "@/app/gazette/[date]/story/[slug]/page";

export const revalidate = 86_400;
export const dynamicParams = true;

export function generateStaticParams() {
  return [];
}
