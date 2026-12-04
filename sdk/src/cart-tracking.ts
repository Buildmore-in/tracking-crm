export interface CartItemInput {
  product_id: string;
  product_name: string;
  category?: string;
  brand?: string;
  quantity: number;
  price: number;
}

export interface CartUpdatePayload {
  cart_id: string;
  items: CartItemInput[];
  currency?: string;
}

export function summarizeCart(items: CartItemInput[]): {
  item_count: number;
  cart_value: number;
} {
  let item_count = 0;
  let cart_value = 0;

  for (const item of items) {
    const qty = Math.max(0, Number(item.quantity || 0));
    const price = Math.max(0, Number(item.price || 0));
    item_count += qty;
    cart_value += qty * price;
  }

  return {
    item_count,
    cart_value: Number(cart_value.toFixed(2)),
  };
}
