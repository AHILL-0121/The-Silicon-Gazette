// Cached (ISR) twin of app/gazette/[date]: middleware rewrites printed past
// editions here, so crawlers and readers hit a static page instead of a render.
export { default } from "@/app/gazette/[date]/layout";
