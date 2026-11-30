"use client";
import { useParams } from "next/navigation";
import { OrderDetail } from "@/components/orders/workspace";
export default function Page() {
  const { id } = useParams<{ id: string }>();
  return <OrderDetail kind="purchase" id={id} />;
}
