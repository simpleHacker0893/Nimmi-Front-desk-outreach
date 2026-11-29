import { RegisterForm } from "../../_shared/register-form";

export default function RegisterPage() {
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">Register a patient</h1>
      <RegisterForm basePath="/reception" />
    </>
  );
}
