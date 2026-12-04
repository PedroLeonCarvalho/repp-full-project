import { z } from "zod";

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Informe um endereço de e-mail válido"),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(1, "Link de redefinição inválido").max(200),
  password: z
    .string()
    .min(6, "A senha deve conter no mínimo 6 caracteres")
    .max(100, "A senha deve conter no máximo 100 caracteres"),
});

export type ForgotPasswordInput = z.input<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.input<typeof resetPasswordSchema>;
