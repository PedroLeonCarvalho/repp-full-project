"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { ZodError } from "zod";
import { getClientIp } from "@/lib/request-ip";
import type { CustomerProfile, LoginInput, RegisterCustomerInput } from "@/features/customer/types";
import {
  AuthServiceError,
  loginCustomer,
  logoutCustomer,
  registerCustomer,
} from "../services/auth-service";
import {
  resetPassword,
  sendPasswordResetForEmail,
} from "../services/password-reset-service";
import {
  forgotPasswordSchema,
  type ForgotPasswordInput,
  type ResetPasswordInput,
} from "../schemas/password-reset-schema";

export type AuthActionResult<T = CustomerProfile> =
  | { success: true; data: T }
  | { success: false; error: string };

export async function registerAction(
  input: RegisterCustomerInput
): Promise<AuthActionResult> {
  try {
    const { customer } = await registerCustomer(input);
    revalidatePath("/");
    return { success: true, data: customer };
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return { success: false, error: err.message };
    }
    if (err instanceof Error) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Erro inesperado ao realizar cadastro." };
  }
}

export async function loginAction(
  input: LoginInput
): Promise<AuthActionResult> {
  try {
    const { customer } = await loginCustomer(input);
    revalidatePath("/");
    return { success: true, data: customer };
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return { success: false, error: err.message };
    }
    if (err instanceof Error) {
      return { success: false, error: err.message };
    }
    return { success: false, error: "Erro inesperado ao realizar login." };
  }
}

export async function logoutAction(): Promise<void> {
  await logoutCustomer();
  revalidatePath("/");
  redirect("/login");
}

export type PasswordResetActionResult =
  | { success: true }
  | { success: false; error: string };

/**
 * Always returns the same success message for any well-formed email, so the
 * response does not reveal whether an account exists. The email work runs
 * after the response is sent, so timing does not reveal it either.
 */
export async function requestPasswordResetAction(
  input: ForgotPasswordInput
): Promise<PasswordResetActionResult> {
  const parsed = forgotPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues[0]?.message ?? "Informe um e-mail válido.",
    };
  }

  const email = parsed.data.email;
  const clientIp = await getClientIp();

  after(async () => {
    try {
      await sendPasswordResetForEmail(email, clientIp);
    } catch (err) {
      console.error("[password-reset] falha ao processar pedido:", err);
    }
  });

  return { success: true };
}

export async function resetPasswordAction(
  input: ResetPasswordInput
): Promise<PasswordResetActionResult> {
  try {
    const clientIp = await getClientIp();
    await resetPassword(input, clientIp);
    return { success: true };
  } catch (err) {
    if (err instanceof AuthServiceError) {
      return { success: false, error: err.message };
    }
    if (err instanceof ZodError) {
      return {
        success: false,
        error: err.issues[0]?.message ?? "Dados inválidos.",
      };
    }
    console.error("[password-reset] falha ao redefinir senha:", err);
    return { success: false, error: "Erro inesperado ao redefinir a senha." };
  }
}
