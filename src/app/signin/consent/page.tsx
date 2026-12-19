import { redirect } from "next/navigation";

export default function ConsentPage(): never {
  redirect("/signin");
}
