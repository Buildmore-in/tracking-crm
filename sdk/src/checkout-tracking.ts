export interface CheckoutStepInput {
  cart_id: string;
  step: string;
  status?: "in_progress" | "payment_attempted" | "payment_failed" | "completed" | "abandoned";
  cart_value: number;
  order_id?: string;
}
