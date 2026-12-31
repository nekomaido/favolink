import { UserPasswordEdit } from "./Auth/UserPasswordEdit";

export function SettingsAuth() {
  return (
    <div className="flex flex-col gap-4">
      <h3 className="font-semibold tracking-tight">Change password</h3>
      <UserPasswordEdit />
    </div>
  );
}
