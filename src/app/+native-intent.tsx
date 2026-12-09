import { routeIncomingLink } from "@/lib/auth/oauth-return";

/** Expo Router asks this about every link that opens or reaches the app. */
export const redirectSystemPath = routeIncomingLink;
