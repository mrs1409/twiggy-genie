// Every refusal has a code (for programs) and a message (for people and the LLM).
const STATUS = {
  INVALID_INPUT: 400,
  UNKNOWN_ALLERGEN: 400,
  UNKNOWN_CITY: 400,
  UNAUTHORIZED: 401,
  WRONG_LOGIN: 401,
  RESTAURANT_NOT_FOUND: 404,
  DISH_NOT_FOUND: 404,
  ORDER_NOT_FOUND: 404,
  CONFIRMATION_NOT_FOUND: 404,
  DISH_NOT_IN_CART: 404,
  ALLERGEN_BLOCKED: 422,
  DIET_BLOCKED: 422,
  OVER_MAX_TOTAL: 422,
  TOO_MANY: 422,
  OUT_OF_AREA: 422,
  EMAIL_TAKEN: 409,
  RESTAURANT_CLOSED: 409,
  CART_HAS_OTHER_RESTAURANT: 409,
  CART_EMPTY: 409,
  CART_CHANGED: 409,
  CONFIRMATION_EXPIRED: 409,
  CONFIRMATION_USED: 409,
  CANNOT_CANCEL: 409,
  RATE_LIMITED: 429,
} as const;

export type ErrorCode = keyof typeof STATUS;
export type Problem = { code: ErrorCode; message: string };

export class DomainError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.status = STATUS[code];
  }
}

export function refuseIf(problem: Problem | null | undefined) {
  if (problem) throw new DomainError(problem.code, problem.message);
}
