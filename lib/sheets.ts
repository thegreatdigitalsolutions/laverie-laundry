import { hashPassword } from "@/lib/auth";
import { PackageItem, packages as defaultPackages } from "@/data/packages";
import { FAQItem, faqs as defaultFaqs } from "@/data/faq";
import { TestimonialItem, defaultTestimonials } from "@/data/testimonials";
import { OutletItem, defaultOutlets } from "@/data/outlets";
import { ProductItem, defaultProducts } from "@/data/products";
import { translateIdToEn, translateListIdToEn } from "@/lib/translator";

export interface AuthResponse {
  success: boolean;
  user?: {
    email: string;
    name: string;
  };
  error?: string;
  isMock?: boolean;
}

const GOOGLE_SCRIPT_URL = process.env.GOOGLE_SCRIPT_URL;

// Configured administrative users with SHA-256 hashed passwords
const CONFIGURED_ADMINS = [
  {
    email: "admin@laverie.com",
    // SHA-256 of "admin123"
    passwordHash: "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9",
    name: "Laverie Admin",
  },
];

/**
 * Authenticate admin using SHA-256 password hashing.
 * Checks configured administrators, then checks backend script endpoint if available.
 */
export async function authenticateAdmin(
  email: string,
  password: string
): Promise<AuthResponse> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanPassword = password.trim();

  if (!cleanEmail || !cleanPassword) {
    return { success: false, error: "Email and password are required." };
  }

  const passwordHash = hashPassword(cleanPassword);

  // Check built-in configured administrators
  const matchedAdmin = CONFIGURED_ADMINS.find(
    (admin) => admin.email === cleanEmail && admin.passwordHash === passwordHash
  );

  if (matchedAdmin) {
    return {
      success: true,
      user: {
        email: matchedAdmin.email,
        name: matchedAdmin.name,
      },
    };
  }

  // If not in configured admins and no backend endpoint is set
  if (!GOOGLE_SCRIPT_URL) {
    return {
      success: false,
      error: "Invalid email or password.",
    };
  }

  // Query Google Apps Script backend for additional admin users
  try {
    const response = await fetch(GOOGLE_SCRIPT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        action: "login",
        email: cleanEmail,
        passwordHash: passwordHash,
        password: cleanPassword,
      }),
      redirect: "follow",
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        success: false,
        error: "Unable to verify credentials with authentication server.",
      };
    }

    const data = await response.json();
    if (data.success && data.user) {
      return {
        success: true,
        user: {
          email: data.user.email,
          name: data.user.name || data.user.email.split("@")[0],
        },
      };
    }

    return {
      success: false,
      error: data.error || "Invalid email or password.",
    };
  } catch {
    return {
      success: false,
      error: "Unable to connect to authentication service. Please try again.",
    };
  }
}

async function enrichPackageTranslations(pkg: PackageItem, index: number): Promise<PackageItem> {
  const defaultPkg = defaultPackages.find((d) => d.id === pkg.id) || defaultPackages[index];
  const title = pkg.title || (await translateIdToEn(pkg.title_id));
  const titleSecondary =
    pkg.titleSecondary
      ? pkg.titleSecondary
      : pkg.titleSecondary_id
      ? await translateIdToEn(pkg.titleSecondary_id)
      : undefined;
  const description = pkg.description || (await translateIdToEn(pkg.description_id));
  const quote = pkg.quote || (await translateIdToEn(pkg.quote_id));
  const price = pkg.price || (await translateIdToEn(pkg.price_id));
  const whatsappMessage_en =
    pkg.whatsappMessage_en || (await translateIdToEn(pkg.whatsappMessage));

  return {
    ...pkg,
    image: defaultPkg?.image || pkg.image || "/images/services/premium-kilo.png",
    title,
    titleSecondary,
    description,
    quote,
    price,
    whatsappMessage_en,
  };
}

function isNewPackageTemplate(items: unknown): items is PackageItem[] {
  return (
    Array.isArray(items) &&
    items.length > 0 &&
    typeof items[0] === "object" &&
    items[0] !== null &&
    "title" in items[0] &&
    "quote" in items[0]
  );
}

/**
 * Ensures all dynamic content fields have English translations populated.
 * If inputted in Indonesian without English, translates on the server and caches it.
 */
async function enrichContentWithTranslations(raw: {
  packages: PackageItem[];
  faqs: FAQItem[];
  testimonials: TestimonialItem[];
  outlets: OutletItem[];
}) {
  const [enrichedPackages, enrichedFaqs, enrichedTestimonials, enrichedOutlets] = await Promise.all([
    Promise.all(raw.packages.map((pkg, idx) => enrichPackageTranslations(pkg, idx))),
    Promise.all(
      raw.faqs.map(async (faq) => {
        const question_en = faq.question_en || (await translateIdToEn(faq.question));
        const answer_en = faq.answer_en || (await translateIdToEn(faq.answer));

        return {
          ...faq,
          question_en,
          answer_en,
        };
      })
    ),
    Promise.all(
      raw.testimonials.map(async (t) => {
        const role_en = t.role_en || (await translateIdToEn(t.role));
        const content_en = t.content_en || (await translateIdToEn(t.content));

        return {
          ...t,
          role_en,
          content_en,
        };
      })
    ),
    Promise.all(
      raw.outlets.map(async (o) => {
        const description_en = o.description_en || (await translateIdToEn(o.description));
        const dispatch_en = o.dispatch_en || (await translateIdToEn(o.dispatch));
        const whatsappMessage_en = o.whatsappMessage_en || (await translateIdToEn(o.whatsappMessage));

        return {
          ...o,
          description_en,
          dispatch_en,
          whatsappMessage_en,
        };
      })
    ),
  ]);

  return {
    packages: enrichedPackages,
    faqs: enrichedFaqs,
    testimonials: enrichedTestimonials,
    outlets: enrichedOutlets,
  };
}

/**
 * Fetch all CMS content from Google Sheets (Packages, FAQs, Testimonials, Outlets, Products)
 * Falls back to local default data if endpoint is unavailable or fails.
 */
export async function getCMSContent(): Promise<{
  packages: PackageItem[];
  faqs: FAQItem[];
  testimonials: TestimonialItem[];
  outlets: OutletItem[];
  products: ProductItem[];
}> {
  if (!GOOGLE_SCRIPT_URL) {
    const enriched = await enrichContentWithTranslations({
      packages: defaultPackages,
      faqs: defaultFaqs,
      testimonials: defaultTestimonials,
      outlets: defaultOutlets,
    });
    return {
      ...enriched,
      products: defaultProducts,
    };
  }

  try {
    const response = await fetch(`${GOOGLE_SCRIPT_URL}?action=getContent`, {
      method: "GET",
      next: { revalidate: 60, tags: ["cms-content"] },
    });

    if (!response.ok) {
      const enriched = await enrichContentWithTranslations({
        packages: defaultPackages,
        faqs: defaultFaqs,
        testimonials: defaultTestimonials,
        outlets: defaultOutlets,
      });
      return {
        ...enriched,
        products: defaultProducts,
      };
    }

    const data = await response.json();
    const rawData = {
      packages: isNewPackageTemplate(data.packages) ? data.packages : defaultPackages,
      faqs: Array.isArray(data.faqs) && data.faqs.length > 0 ? data.faqs : defaultFaqs,
      testimonials:
        Array.isArray(data.testimonials) && data.testimonials.length > 0
          ? data.testimonials
          : defaultTestimonials,
      outlets:
        Array.isArray(data.outlets) && data.outlets.length > 0
          ? data.outlets
          : defaultOutlets,
    };

    const enriched = await enrichContentWithTranslations(rawData);
    return {
      ...enriched,
      products:
        Array.isArray(data.products) && data.products.length > 0
          ? data.products
          : defaultProducts,
    };
  } catch {
    const enriched = await enrichContentWithTranslations({
      packages: defaultPackages,
      faqs: defaultFaqs,
      testimonials: defaultTestimonials,
      outlets: defaultOutlets,
    });
    return {
      ...enriched,
      products: defaultProducts,
    };
  }
}

/**
 * Fetch Products from Google Sheets
 */
export async function getProducts(): Promise<ProductItem[]> {
  const content = await getCMSContent();
  return content.products || defaultProducts;
}

/**
 * Fetch Packages from Google Sheets
 */
export async function getPackages(): Promise<PackageItem[]> {
  const content = await getCMSContent();
  return content.packages;
}

/**
 * Fetch FAQs from Google Sheets
 */
export async function getFaqs(): Promise<FAQItem[]> {
  const content = await getCMSContent();
  return content.faqs;
}

/**
 * Fetch Testimonials from Google Sheets
 */
export async function getTestimonials(): Promise<TestimonialItem[]> {
  const content = await getCMSContent();
  return content.testimonials;
}

/**
 * Fetch Outlets from Google Sheets
 */
export async function getOutlets(): Promise<OutletItem[]> {
  const content = await getCMSContent();
  return content.outlets;
}

/**
 * Save Outlets to Google Sheet
 */
export async function saveOutletsToSheet(
  outletsList: OutletItem[]
): Promise<{ success: boolean; message?: string; error?: string }> {
  if (!GOOGLE_SCRIPT_URL) {
    return { success: false, error: "GOOGLE_SCRIPT_URL is not configured in environment variables." };
  }

  try {
    const enrichedOutlets = await Promise.all(
      outletsList.map(async (o) => ({
        ...o,
        description_en: o.description_en || (await translateIdToEn(o.description)),
        dispatch_en: o.dispatch_en || (await translateIdToEn(o.dispatch)),
        whatsappMessage_en: o.whatsappMessage_en || (await translateIdToEn(o.whatsappMessage)),
      }))
    );

    const response = await fetch(GOOGLE_SCRIPT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        action: "updateOutlets",
        outlets: enrichedOutlets,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      return { success: false, error: `Server returned status ${response.status}` };
    }

    const data = await response.json();
    if (!data.success && data.error && data.error.includes("Unknown action")) {
      return {
        success: false,
        error: "Google Apps Script Web App is running an older deployment. In Apps Script, click Deploy > Manage deployments > Edit (pencil icon) > Version: New version > Deploy.",
      };
    }
    return data;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Connection failed";
    return { success: false, error: `Failed to save outlets: ${message}` };
  }
}

/**
 * Save Packages to Google Sheet
 */
export async function savePackagesToSheet(
  packagesList: PackageItem[]
): Promise<{ success: boolean; message?: string; error?: string }> {
  if (!GOOGLE_SCRIPT_URL) {
    return { success: false, error: "GOOGLE_SCRIPT_URL is not configured in environment variables." };
  }

  try {
    const enrichedPackages = await Promise.all(
      packagesList.map((pkg, idx) => enrichPackageTranslations(pkg, idx))
    );

    const response = await fetch(GOOGLE_SCRIPT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        action: "updatePackages",
        packages: enrichedPackages,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      return { success: false, error: `Server returned status ${response.status}` };
    }

    const data = await response.json();
    if (!data.success && data.error && data.error.includes("Unknown action")) {
      return {
        success: false,
        error: "Google Apps Script Web App is running an older deployment. In Apps Script, click Deploy > Manage deployments > Edit (pencil icon) > Version: New version > Deploy.",
      };
    }
    return data;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Connection failed";
    return { success: false, error: `Failed to save packages: ${message}` };
  }
}

/**
 * Save FAQs to Google Sheet
 */
export async function saveFaqsToSheet(
  faqsList: FAQItem[]
): Promise<{ success: boolean; message?: string; error?: string }> {
  if (!GOOGLE_SCRIPT_URL) {
    return { success: false, error: "GOOGLE_SCRIPT_URL is not configured in environment variables." };
  }

  try {
    const enrichedFaqs = await Promise.all(
      faqsList.map(async (faq) => ({
        ...faq,
        question_en: faq.question_en || (await translateIdToEn(faq.question)),
        answer_en: faq.answer_en || (await translateIdToEn(faq.answer)),
      }))
    );

    const response = await fetch(GOOGLE_SCRIPT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        action: "updateFaqs",
        faqs: enrichedFaqs,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      return { success: false, error: `Server returned status ${response.status}` };
    }

    const data = await response.json();
    if (!data.success && data.error && data.error.includes("Unknown action")) {
      return {
        success: false,
        error: "Google Apps Script Web App is running an older deployment. In Apps Script, click Deploy > Manage deployments > Edit (pencil icon) > Version: New version > Deploy.",
      };
    }
    return data;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Connection failed";
    return { success: false, error: `Failed to save FAQs: ${message}` };
  }
}

/**
 * Save Testimonials to Google Sheet
 */
export async function saveTestimonialsToSheet(
  testimonialsList: TestimonialItem[]
): Promise<{ success: boolean; message?: string; error?: string }> {
  if (!GOOGLE_SCRIPT_URL) {
    return { success: false, error: "GOOGLE_SCRIPT_URL is not configured in environment variables." };
  }

  try {
    const enrichedTestimonials = await Promise.all(
      testimonialsList.map(async (t) => ({
        ...t,
        role_en: t.role_en || (await translateIdToEn(t.role)),
        content_en: t.content_en || (await translateIdToEn(t.content)),
      }))
    );

    const response = await fetch(GOOGLE_SCRIPT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        action: "updateTestimonials",
        testimonials: enrichedTestimonials,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      return { success: false, error: `Server returned status ${response.status}` };
    }

    const data = await response.json();
    if (!data.success && data.error && data.error.includes("Unknown action")) {
      return {
        success: false,
        error: "Google Apps Script Web App is running an older deployment. In Apps Script, click Deploy > Manage deployments > Edit (pencil icon) > Version: New version > Deploy.",
      };
    }
    return data;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Connection failed";
    return { success: false, error: `Failed to save testimonials: ${message}` };
  }
}

/**
 * Save Products to Google Sheet (Sheet name: products)
 */
export async function saveProductsToSheet(
  productsList: ProductItem[]
): Promise<{ success: boolean; message?: string; error?: string }> {
  if (!GOOGLE_SCRIPT_URL) {
    return { success: false, error: "GOOGLE_SCRIPT_URL is not configured in environment variables." };
  }

  try {
    const response = await fetch(GOOGLE_SCRIPT_URL, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
      },
      body: JSON.stringify({
        action: "updateProducts",
        products: productsList,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      return { success: false, error: `Server returned status ${response.status}` };
    }

    const data = await response.json();
    if (!data.success && data.error && data.error.includes("Unknown action")) {
      return {
        success: false,
        error: "Google Apps Script Web App is running an older deployment. In Apps Script, click Deploy > Manage deployments > Edit (pencil icon) > Version: New version > Deploy.",
      };
    }
    return data;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Connection failed";
    return { success: false, error: `Failed to save products: ${message}` };
  }
}
