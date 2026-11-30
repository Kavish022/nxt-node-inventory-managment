export type FieldRule = {
  label: string;
  type?: "text" | "tel" | "email" | "number" | "textarea" | "lookup" | "select";
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  precision?: number;
  pattern?: RegExp;
  patternMessage?: string;
  hint?: string;
  placeholder?: string;
  autoComplete?: string;
};

export const MAX_AMOUNT = 9999999999.99;
export const MAX_QUANTITY = 9999999999.9999;
export function validPhone(value: string): boolean {
  const text = value.trim();
  const digits = text.replace(/\D/g, "");
  if (
    !/^\+?[0-9(][0-9 ()-]*[0-9)]$/.test(text) ||
    /\(\s*\)/.test(text) ||
    digits.length < 7 ||
    digits.length > 15
  )
    return false;
  let open = false;
  for (const character of text) {
    if (character === "(") {
      if (open) return false;
      open = true;
    }
    if (character === ")") {
      if (!open) return false;
      open = false;
    }
  }
  return !open;
}

export function validateField(
  value: string,
  rule: FieldRule,
): string | undefined {
  const text = value.trim();
  if (!text) return rule.required ? `${rule.label} is required.` : undefined;
  if (rule.minLength && text.length < rule.minLength)
    return `Use at least ${rule.minLength} characters for ${rule.label.toLowerCase()}.`;
  if (rule.maxLength && text.length > rule.maxLength)
    return `Use at most ${rule.maxLength} characters for ${rule.label.toLowerCase()}.`;
  if (rule.type === "lookup" && (!/^\d+$/.test(text) || Number(text) <= 0))
    return `Choose a ${rule.label.toLowerCase()}.`;
  if (rule.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text))
    return "Enter an email such as name@example.com.";
  if (rule.type === "tel" && !validPhone(text))
    return "Use 7–15 digits with an optional leading +, spaces, hyphens or balanced parentheses.";
  if (rule.type === "number") {
    if (
      !/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) ||
      !Number.isFinite(Number(text))
    )
      return "Enter a non-negative number using digits and a decimal point.";
    const numeric = Number(text);
    if (rule.min !== undefined && numeric < rule.min)
      return `${rule.label} must be at least ${rule.min}.`;
    if (rule.max !== undefined && numeric > rule.max)
      return `${rule.label} must be at most ${rule.max}.`;
    if (
      rule.precision !== undefined &&
      (text.split(".")[1]?.length ?? 0) > rule.precision
    )
      return `Use at most ${rule.precision} decimal places.`;
  }
  if (rule.pattern && !rule.pattern.test(text))
    return rule.patternMessage || `Enter a valid ${rule.label.toLowerCase()}.`;
  return undefined;
}

export function entityFieldRule(
  resource: string,
  key: string,
): Partial<FieldRule> {
  const common: Record<string, Partial<FieldRule>> = {
    name: {
      required: true,
      minLength: 2,
      maxLength:
        resource === "categories" ? 120 : resource === "warehouses" ? 160 : 180,
      hint: `2–${resource === "categories" ? 120 : resource === "warehouses" ? 160 : 180} characters; leading and trailing spaces are removed.`,
      placeholder:
        resource === "products"
          ? "Industrial motor"
          : resource === "categories"
            ? "Electrical components"
            : "Acme Industries",
    },
    email: {
      type: "email",
      maxLength: 255,
      hint: "A valid email address, e.g. purchasing@example.com.",
      placeholder: "name@example.com",
      autoComplete: "email",
    },
    phone: {
      type: "tel",
      maxLength: 40,
      hint: "7–15 digits. A leading +, spaces, hyphens and parentheses are allowed.",
      placeholder: "+91 98765 43210",
      autoComplete: "tel",
    },
    city: {
      maxLength: 100,
      hint: "City or locality name, up to 100 characters.",
      placeholder: "Mumbai",
      autoComplete: "address-level2",
    },
    country: {
      maxLength: 100,
      hint: "Country name or two-letter country code.",
      placeholder: "India or IN",
      autoComplete: "country-name",
    },
    address: {
      maxLength: 255,
      hint: "Street, building and postal details; up to 255 characters.",
      placeholder: "Building, street, area and postal code",
      autoComplete: "street-address",
    },
    billingAddress: {
      maxLength: 255,
      hint: "Billing address; up to 255 characters.",
      placeholder: "Building, street, area and postal code",
      autoComplete: "billing street-address",
    },
    shippingAddress: {
      maxLength: 255,
      hint: "Delivery address; up to 255 characters.",
      placeholder: "Building, street, area and postal code",
      autoComplete: "shipping street-address",
    },
    taxId: {
      maxLength: 64,
      hint: "Business tax identifier; up to 64 characters. Formats vary by country.",
      placeholder: "Business tax identifier",
    },
    sku: {
      required: true,
      maxLength: 64,
      pattern: /^[A-Za-z0-9][A-Za-z0-9._/-]*$/,
      patternMessage:
        "Start with a letter or digit; use only letters, digits, periods, hyphens, underscores or slashes.",
      hint: "Unique code, up to 64 characters. Letters, digits, . - _ / are allowed.",
      placeholder: "MOTOR-001",
    },
    code: {
      required: true,
      minLength: 2,
      maxLength: 32,
      pattern: /^[A-Za-z0-9][A-Za-z0-9_-]*$/,
      patternMessage:
        "Start with a letter or digit; use only letters, digits, hyphens or underscores.",
      hint: "2–32 characters; letters, digits, hyphens and underscores.",
      placeholder: "WH-WEST",
    },
    barcode: {
      maxLength: 64,
      pattern: /^[A-Za-z0-9][A-Za-z0-9._/-]*$/,
      patternMessage:
        "Use letters, digits, periods, hyphens, underscores or slashes.",
      hint: "Optional unique barcode value, up to 64 characters.",
      placeholder: "8901234567890",
    },
    brand: {
      maxLength: 120,
      hint: "Brand or manufacturer; up to 120 characters.",
      placeholder: "Manufacturer name",
    },
    unitOfMeasure: {
      required: true,
      minLength: 1,
      maxLength: 32,
      hint: "Unit used for stock quantities, e.g. pcs, kg, litre or box.",
      placeholder: "pcs",
    },
    description: {
      maxLength: 2000,
      hint: "Additional details; up to 2,000 characters.",
      placeholder: "Useful details about this record",
    },
    categoryId: {
      hint: "Choose an existing category. Search if it is not in the current choices.",
    },
    parentId: {
      hint: "Choose a parent to create a subcategory, or leave empty for a top-level category.",
    },
    status: {
      hint: "Active products can be used in new orders; drafts cannot.",
    },
  };
  if (["costPrice", "sellingPrice"].includes(key))
    return {
      type: "number",
      min: 0,
      max: MAX_AMOUNT,
      precision: 2,
      hint: "Zero or greater; up to 2 decimal places.",
      placeholder: "0.00",
    };
  if (["minStockLevel", "maxStockLevel", "reorderQuantity"].includes(key))
    return {
      type: "number",
      min: 0,
      max: MAX_QUANTITY,
      precision: 4,
      hint: "Zero or greater; up to 4 decimal places.",
      placeholder: "0",
    };
  return common[key] || {};
}
