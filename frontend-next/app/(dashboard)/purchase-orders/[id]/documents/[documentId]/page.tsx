"use client";
import { useParams } from "next/navigation";
import { OrderDocument } from "@/components/orders/document";
export default function Page() {
  const { id, documentId } = useParams<{ id: string; documentId: string }>();
  return <OrderDocument kind="purchase" id={id} documentId={documentId} />;
}
