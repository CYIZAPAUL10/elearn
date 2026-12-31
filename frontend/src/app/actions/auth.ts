"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { apiPost } from "@/lib/api";
import { relaySessionCookie } from "@/lib/session";
import type { FormState } from "@/lib/form-state";

function text(fd: FormData, key: string) {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export async function registerAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const displayName = text(formData, "displayName");
  const email = text(formData, "email");
  const username = text(formData, "username");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const values = { displayName, email, username };

  const errors: Record<string, string[]> = {};
  if (!displayName) errors.displayName = ["Enter your name."];
  if (!email && !username) {
    errors.email = [
      "Enter an email address, or choose a username if you do not have one.",
    ];
  }
  if (!password) {
    errors.password = ["Create a password."];
  } else if (!confirmPassword) {
    errors.confirmPassword = ["Enter your password again to confirm it."];
  } else if (password !== confirmPassword) {
    errors.confirmPassword = [
      "The passwords do not match. Type the same password in both fields.",
    ];
  }
  if (Object.keys(errors).length > 0) return { errors, values };

  let res: Response;
  try {
    res = await apiPost("/auth/register", {
      displayName,
      email: email || undefined,
      username: username || undefined,
      password,
    });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  if (res.status === 201) {
    await relaySessionCookie(res);
    redirect("/dashboard");
  }

  const data = (await res.json().catch(() => ({}))) as {
    fields?: Record<string, string[]>;
    message?: string;
  };
  if (res.status === 400 && data.fields) return { errors: data.fields, values };
  if (res.status === 409) return { message: data.message, values };
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", values };
  }
  return { message: "Something went wrong. Please try again.", values };
}

export async function loginAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const identifier = text(formData, "identifier");
  const password = String(formData.get("password") ?? "");
  const values = { identifier };

  const errors: Record<string, string[]> = {};
  if (!identifier) errors.identifier = ["Enter your email or username."];
  if (!password) errors.password = ["Enter your password."];
  if (Object.keys(errors).length > 0) return { errors, values };

  let res: Response;
  try {
    res = await apiPost("/auth/login", { identifier, password });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  if (res.ok) {
    await relaySessionCookie(res);
    redirect("/dashboard");
  }

  if (res.status === 401) {
    return { message: "The email, username or password is not correct.", values };
  }
  if (res.status === 429) {
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      message?: string;
    };
    const message =
      data.error === "login_locked" && data.message
        ? data.message
        : "Too many attempts. Please wait a minute and try again.";
    return { message, values };
  }
  return { message: "Something went wrong. Please try again.", values };
}

export async function logoutAction() {
  try {
    await apiPost("/auth/logout");
  } catch {
    // Even if the backend is unreachable, clear the browser cookie below.
  }
  (await cookies()).delete("sid");
  redirect("/");
}

export async function acceptInviteAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const token = String(formData.get("token") ?? "");
  const displayName = text(formData, "displayName");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const values = { displayName };

  const errors: Record<string, string[]> = {};
  if (!displayName) errors.displayName = ["Enter your name."];
  if (!password) {
    errors.password = ["Create a password."];
  } else if (!confirmPassword) {
    errors.confirmPassword = ["Enter your password again to confirm it."];
  } else if (password !== confirmPassword) {
    errors.confirmPassword = [
      "The passwords do not match. Type the same password in both fields.",
    ];
  }
  if (Object.keys(errors).length > 0) return { errors, values };

  let res: Response;
  try {
    res = await apiPost(`/invitations/${encodeURIComponent(token)}/accept`, {
      displayName,
      password,
    });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  if (res.status === 201) {
    await relaySessionCookie(res);
    redirect("/dashboard");
  }

  const data = (await res.json().catch(() => ({}))) as {
    fields?: Record<string, string[]>;
    message?: string;
  };
  if (res.status === 400 && data.fields) return { errors: data.fields, values };
  if (res.status === 404 || res.status === 409) {
    return { message: data.message, values };
  }
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", values };
  }
  return { message: "Something went wrong. Please try again.", values };
}

export async function resetPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const identifier = text(formData, "identifier");
  const code = text(formData, "code");
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const values = { identifier, code };

  const errors: Record<string, string[]> = {};
  if (!identifier) errors.identifier = ["Enter your username or email address."];
  if (!code) errors.code = ["Enter your reset code."];
  if (!password) {
    errors.password = ["Create a new password."];
  } else if (!confirmPassword) {
    errors.confirmPassword = ["Enter your new password again to confirm it."];
  } else if (password !== confirmPassword) {
    errors.confirmPassword = [
      "The passwords do not match. Type the same password in both fields.",
    ];
  }
  if (Object.keys(errors).length > 0) return { errors, values };

  let res: Response;
  try {
    res = await apiPost("/auth/reset-password", { identifier, code, password });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  if (res.ok) redirect("/login?notice=password_changed");

  const data = (await res.json().catch(() => ({}))) as {
    fields?: Record<string, string[]>;
    message?: string;
  };
  if (res.status === 400 && data.fields) return { errors: data.fields, values };
  if (res.status === 400) return { message: data.message, values };
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", values };
  }
  return { message: "Something went wrong. Please try again.", values };
}

export async function forgotPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const identifier = text(formData, "identifier");
  const values = { identifier };
  if (!identifier) {
    return { errors: { identifier: ["Enter your email address or username."] }, values };
  }

  let res: Response;
  try {
    res = await apiPost("/auth/forgot-password", { identifier });
  } catch {
    return { message: "We could not reach the server. Please try again.", values };
  }

  // The same answer for every account, so the page never shows who has one.
  if (res.ok) redirect("/forgot-password?notice=sent");

  const data = (await res.json().catch(() => ({}))) as { fields?: Record<string, string[]> };
  if (res.status === 400 && data.fields) return { errors: data.fields, values };
  if (res.status === 429) {
    return { message: "Too many attempts. Please wait a minute and try again.", values };
  }
  return { message: "Something went wrong. Please try again.", values };
}
