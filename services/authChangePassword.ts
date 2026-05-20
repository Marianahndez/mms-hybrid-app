/**
 * Cambio de contraseña con Firebase Auth (usuarios Email/contraseña).
 * Reautentica con la contraseña actual y luego aplica updatePassword.
 * @see https://firebase.google.com/docs/auth/web/manage-users#re-authenticate_a_user
 */
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from "firebase/auth";
import { auth } from "./firebase";

export const AUTH_NOT_PASSWORD_PROVIDER = "AUTH_NOT_PASSWORD_PROVIDER";
export const AUTH_NO_EMAIL = "AUTH_NO_EMAIL";

export async function changePasswordWithCurrent(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = auth.currentUser;
  if (!user?.email) {
    throw new Error(AUTH_NO_EMAIL);
  }
  const hasPasswordProvider = user.providerData.some(
    (p) => p.providerId === "password",
  );
  if (!hasPasswordProvider) {
    throw new Error(AUTH_NOT_PASSWORD_PROVIDER);
  }
  const credential = EmailAuthProvider.credential(
    user.email,
    currentPassword.trim(),
  );
  await reauthenticateWithCredential(user, credential);
  await updatePassword(user, newPassword.trim());
}
