import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Sign-in only, not authorisation (02-design §5): every page except these needs a signed-in user.
// Who may see what is decided in lib/access.ts on every read.
const isPublic = createRouteMatcher(["/", "/demo(.*)", "/sign-in(.*)", "/sign-up(.*)", "/api/health/db"]);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublic(request)) await auth.protect();
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
