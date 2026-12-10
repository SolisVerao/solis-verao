import { CheckoutReturnView } from "@/components/CheckoutReturnView";

export const dynamic = "force-dynamic";

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{
    order?: string;
    external_reference?: string;
  }>;
}) {
  const params = await searchParams;
  const orderId = params.order || params.external_reference || "";
  return <CheckoutReturnView orderId={orderId} />;
}
