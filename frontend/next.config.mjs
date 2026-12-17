/** @type {import('next').NextConfig} */
const nextConfig = {
	// The app never uses next/image. Disabling the optimizer removes the
	// /_next/image attack surface (several Next.js advisories target it).
	images: {
		unoptimized: true
	},
	poweredByHeader: false,
	// The social-card routes read their fonts from disk at request time.
	outputFileTracingIncludes: {
		"/og/[date]": ["./assets/fonts/**"],
		"/og/[date]/[slug]": ["./assets/fonts/**"]
	},
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [
					{ key: "X-Content-Type-Options", value: "nosniff" },
					{ key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
					{ key: "X-Frame-Options", value: "DENY" },
					{ key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" }
				]
			},
			{
				source: "/analytics",
				headers: [
					{ key: "Cache-Control", value: "no-store" },
					{ key: "X-Robots-Tag", value: "noindex, nofollow" }
				]
			},
			{
				// The bundle route sets its own (private, short) cache header.
				source: "/api/analytics/:path((?!bundle$).*)",
				headers: [{ key: "Cache-Control", value: "no-store" }]
			},
			{
				source: "/api/track",
				headers: [{ key: "Cache-Control", value: "no-store" }]
			}
		];
	}
};

export default nextConfig;
