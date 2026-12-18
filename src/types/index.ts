export type UserRole = "USER" | "SELLER" | "MASTER";

export type TimeDealStatus = "SCHEDULED" | "IN_PROGRESS" | "SOLD_OUT" | "ENDED";

export type OrderStatus =
  | "PENDING"
  | "PAID"
  | "PURCHASE_CONFIRMED"
  | "CANCELLED"
  | "REFUNDED";

/** Spring Page 응답 */
export interface Page<T> {
  content: T[];
  totalElements: number;
  number: number;
  last: boolean;
}

/** 목록에 나오는 타임딜 */
export interface TimeDealSummary {
  id: string;
  title: string;
  description: string;
  price: number;
  status: string;
  startAt: string;
  endAt: string;
  imageUrl?: string | null;
}

export interface TimeDealProduct {
  /** 타임딜 상품 ID (재고 등록용) */
  id: string;
  /** 재고 ID (주문용). 재고를 아직 등록하지 않았으면 null */
  stockId: string | null;
  productId: string;
  productOptionId: string;
  availableStock: number;
  timeDealProductStatus: string;
}

export interface TimeDealDetail {
  timeDeal: {
    id: string;
    timeDealInfo: { title: string; description: string };
    price: { amount: number };
    /** quantity 가 없으면 1인당 구매 제한이 없다 */
    limitQuantity: { quantity: number | null } | null;
    period: { startAt: string; endAt: string };
    status: TimeDealStatus;
    imageUrl?: string | null;
  };
  timeDealProdutResultList: TimeDealProduct[];
}

export interface Product {
  productId: string;
  productName: string;
  companyName: string;
  description: string;
  price: number;
  category: string;
  isActive: boolean;
  imageUrl?: string | null;
}

export interface ProductDetail extends Product {
  productOptionsResult: { optionId: string; size: string; color: string }[];
}

export interface OrderSummary {
  orderId: string;
  orderStatus: OrderStatus;
  finalAmount: number;
  orderedAt: string;
  itemCount: number;
  firstProductName: string | null;
}

export interface OrderDetail {
  orderId: string;
  orderStatus: OrderStatus;
  totalAmount: number;
  pointUsed: number;
  finalAmount: number;
  orderItems: {
    orderItemId: string;
    productName: string;
    optionName: string | null;
    quantity: number;
    subtotal: number;
  }[];
  shippingInfo: {
    recipientName: string;
    recipientPhone: string;
    addressBase: string;
    addressDetail: string;
  } | null;
}

export interface ShippingAddress {
  addressId: number;
  recipientName: string;
  recipientPhone: string;
  zipCode: string;
  addressBase: string;
  addressDetail: string;
  deliveryMessage: string | null;
  isDefault: boolean;
}
