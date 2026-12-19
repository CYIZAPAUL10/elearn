import PasswordForm from "./PasswordForm";
// Shown in place of every page while a person still uses a temporary password.
// The server also refuses every other request, so this is only the friendly side.
export default function MustChangePassword() {
  return (
    <>
      <h1>Choose a new password</h1>
      <p>
        An admin gave you a temporary password. Before you continue, choose a password that only you know. Use at
        least 10 characters.
      </p>
      <PasswordForm forced />
    </>
  );
}