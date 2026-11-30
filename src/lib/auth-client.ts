"use client";
import { createAuthClient } from "better-auth/react";

/** Aynı origin üzerinden /api/auth uç noktalarına gider (her alt alan adında çalışır) */
export const authClient = createAuthClient();
export const { signIn, signOut, useSession, requestPasswordReset, resetPassword } = authClient;
