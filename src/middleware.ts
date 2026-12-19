import { defineMiddleware } from "astro:middleware";

import { authenticateRequest } from "@/lib/auth";
import {
  isLoginPath,
  isPublicPath,
  normalizePath,
  unauthorizedResponse,
} from "@/lib/auth-gate";

export const onRequest = defineMiddleware(async (context, next) => {
  const pathname = normalizePath(context.url.pathname);
  context.locals.user = null;
  context.locals.session = null;

  const publicPath = isPublicPath(pathname, { dev: import.meta.env.DEV });
  if (publicPath) {
    if (isLoginPath(pathname)) {
      const result = await authenticateRequest(context.request.headers);
      if (result) {
        context.locals.user = result.user;
        context.locals.session = result.session;
      }
    }
    return next();
  }

  const result = await authenticateRequest(context.request.headers);
  if (!result) {
    return unauthorizedResponse(pathname, context.url.search);
  }

  context.locals.user = result.user;
  context.locals.session = result.session;
  return next();
});
