export type FormState = {
  errors?: Record<string, string[]>;
  message?: string;
  success?: string;
  values?: Record<string, string>;
} | null;