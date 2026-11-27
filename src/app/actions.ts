"use server";

import { redirect } from "next/navigation";
import { login, logout, homeFor } from "@/lib/auth";

export type LoginState = { error?: string };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") || "");
  const password = String(formData.get("password") || "");
  if (!username || !password) return { error: "Enter your username and password." };

  const result = await login(username, password);
  if (!result.ok) return { error: result.reason };
  redirect(homeFor(result.role));
}

export async function logoutAction() {
  await logout();
  redirect("/");
}
