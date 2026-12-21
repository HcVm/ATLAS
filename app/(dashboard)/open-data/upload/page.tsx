import { notFound } from "next/navigation"
import { getAuthenticatedActor } from "@/lib/server-auth"
import UploadForm from "./upload-form"

export default async function OpenDataUploadPage() {
  const actor = await getAuthenticatedActor()
  if (!actor?.isAdmin) notFound()
  return <UploadForm />
}
