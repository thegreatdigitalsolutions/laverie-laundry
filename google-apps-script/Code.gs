/**
 * Laverie Laundry - Google Sheets CMS Backend
 * 
 * Manages Auth, Packages, FAQs, and Testimonials in Google Sheets.
 */

function doGet(e) {
  try {
    const action = e && e.parameter ? e.parameter.action : "getContent";

    if (action === "initSheets") {
      const result = initSpreadsheet();
      return createJsonResponse({ success: true, message: result });
    }

    if (action === "getContent" || !action) {
      return createJsonResponse({
        success: true,
        packages: getPackagesData(),
        faqs: getFaqsData(),
        testimonials: getTestimonialsData(),
        outlets: getOutletsData(),
        products: getProductsData(),
        timestamp: new Date().toISOString(),
      });
    }

    if (action === "getProducts") {
      return createJsonResponse({
        success: true,
        products: getProductsData(),
        timestamp: new Date().toISOString(),
      });
    }

    return createJsonResponse({
      status: "online",
      service: "Laverie Laundry CMS API",
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return createJsonResponse({ success: false, error: err.toString() });
  }
}

function doPost(e) {
  try {
    let payload = {};
    if (e && e.postData && e.postData.contents) {
      try {
        payload = JSON.parse(e.postData.contents);
      } catch (parseErr) {
        return createJsonResponse({ success: false, error: "Invalid JSON body" });
      }
    } else if (e && e.parameter) {
      payload = e.parameter;
    }

    const action = payload.action;

    if (action === "login") {
      return handleLogin(payload.email, payload.password, payload.passwordHash);
    }

    if (action === "getContent") {
      return createJsonResponse({
        success: true,
        packages: getPackagesData(),
        faqs: getFaqsData(),
        testimonials: getTestimonialsData(),
        outlets: getOutletsData(),
        products: getProductsData(),
      });
    }

    if (action === "updatePackages") {
      return savePackagesData(payload.packages);
    }

    if (action === "updateProducts") {
      return saveProductsData(payload.products);
    }

    if (action === "updateOutlets") {
      return saveOutletsData(payload.outlets);
    }

    if (action === "updateFaqs") {
      return saveFaqsData(payload.faqs);
    }

    if (action === "updateTestimonials") {
      return saveTestimonialsData(payload.testimonials);
    }

    if (action === "initSheets") {
      const result = initSpreadsheet();
      return createJsonResponse({ success: true, message: result });
    }

    return createJsonResponse({
      success: false,
      error: "Unknown action: " + action,
    });
  } catch (err) {
    return createJsonResponse({
      success: false,
      error: "Server error: " + err.toString(),
    });
  }
}

// ==========================================
// TRANSLATION ENGINE (LanguageApp)
// ==========================================

function translateIdToEn(text) {
  if (!text || typeof text !== "string") return "";
  var clean = text.trim();
  if (!clean) return "";
  try {
    return LanguageApp.translate(clean, "id", "en");
  } catch (err) {
    Logger.log("translateIdToEn error for '" + clean + "': " + err.toString());
    return clean;
  }
}

function translateListIdToEn(list) {
  if (!Array.isArray(list)) return [];
  return list.map(function (item) {
    return translateIdToEn(item);
  });
}

// ==========================================
// AUTHENTICATION
// ==========================================

function handleLogin(email, password, passwordHash) {
  if (!email || (!password && !passwordHash)) {
    return createJsonResponse({
      success: false,
      error: "Email and password are required.",
    });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Auth") || ss.getSheetByName("Auth Sheet");

  if (!sheet) {
    // If Auth sheet doesn't exist, create it with default Laverie Admin user
    sheet = ss.insertSheet("Auth");
    sheet.appendRow(["email", "password", "name"]);
    sheet.appendRow([
      "admin@laverie.com",
      "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9",
      "Laverie Admin",
    ]);
  }

  const data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    // Append default admin row if sheet is empty
    sheet.appendRow([
      "admin@laverie.com",
      "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9",
      "Laverie Admin",
    ]);
    return createJsonResponse({
      success: true,
      user: {
        email: "admin@laverie.com",
        name: "Laverie Admin",
      },
    });
  }

  const headers = data[0].map(function (h) {
    return String(h).trim().toLowerCase();
  });

  let emailCol = headers.indexOf("email");
  let passCol = headers.indexOf("password");
  let nameCol = headers.indexOf("name");

  if (emailCol === -1) emailCol = 0;
  if (passCol === -1) passCol = 1;
  if (nameCol === -1) nameCol = 2;

  const targetEmail = String(email).trim().toLowerCase();
  const inputPassword = String(password || "").trim();
  const inputHash = String(
    passwordHash || (inputPassword ? hashSha256(inputPassword) : "")
  ).trim().toLowerCase();

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const rowEmail = String(row[emailCol] || "").trim().toLowerCase();
    const rowPass = String(row[passCol] || "").trim();
    const rowName = nameCol < row.length ? String(row[nameCol] || "").trim() : "";

    if (rowEmail === targetEmail) {
      const isMatch =
        (inputHash && rowPass.toLowerCase() === inputHash) ||
        (inputPassword && hashSha256(inputPassword).toLowerCase() === rowPass.toLowerCase()) ||
        (inputPassword && rowPass === inputPassword);

      if (isMatch) {
        return createJsonResponse({
          success: true,
          user: {
            email: rowEmail,
            name: rowName || "Laverie Admin",
          },
        });
      } else {
        return createJsonResponse({
          success: false,
          error: "Invalid email or password.",
        });
      }
    }
  }

  return createJsonResponse({
    success: false,
    error: "Invalid email or password.",
  });
}

// ==========================================
// PACKAGES MODULE
// ==========================================

const PACKAGE_HEADERS = [
  "id",
  "title",
  "title_id",
  "titleSecondary",
  "titleSecondary_id",
  "quote",
  "quote_id",
  "description",
  "description_id",
  "price",
  "price_id",
  "whatsappMessage",
  "whatsappMessage_en",
];

function getPackagesSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Packages");
  if (!sheet) {
    sheet = ss.insertSheet("Packages");
    seedDefaultPackages(sheet);
  }
  return sheet;
}

function getPackagesData() {
  const sheet = getPackagesSheet();
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    seedDefaultPackages(sheet);
    return getDefaultPackagesList();
  }

  const headers = data[0].map(function (h) {
    return String(h).trim().toLowerCase();
  });

  // If the sheet still uses the legacy schema (no title/quote columns), return new defaults
  if (headers.indexOf("title") === -1 && headers.indexOf("title_id") === -1) {
    return getDefaultPackagesList();
  }

  const col = function (name) {
    return headers.indexOf(name.toLowerCase());
  };
  const cell = function (row, name, fallback) {
    const idx = col(name);
    if (idx === -1 || idx >= row.length) return fallback !== undefined ? fallback : "";
    const val = row[idx];
    return val !== undefined && val !== null ? String(val).trim() : (fallback !== undefined ? fallback : "");
  };

  const packages = [];

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const id = cell(row, "id", "pkg-" + i);
    const titleId = cell(row, "title_id");
    const titleEn = cell(row, "title") || translateIdToEn(titleId);
    if (!titleId && !titleEn) continue;

    const titleSecondaryId = cell(row, "titleSecondary_id");
    const titleSecondaryEn = cell(row, "titleSecondary") || (titleSecondaryId ? translateIdToEn(titleSecondaryId) : "");
    const descId = cell(row, "description_id");
    const descEn = cell(row, "description") || translateIdToEn(descId);
    const quoteId = cell(row, "quote_id");
    const quoteEn = cell(row, "quote") || translateIdToEn(quoteId);
    const priceId = cell(row, "price_id");
    const priceEn = cell(row, "price") || translateIdToEn(priceId);
    const waId = cell(row, "whatsappMessage");
    const waEn = cell(row, "whatsappMessage_en") || translateIdToEn(waId);

    packages.push({
      id: id,
      title: titleEn,
      title_id: titleId || titleEn,
      titleSecondary: titleSecondaryEn || undefined,
      titleSecondary_id: titleSecondaryId || undefined,
      quote: quoteEn,
      quote_id: quoteId || quoteEn,
      description: descEn,
      description_id: descId || descEn,
      price: priceEn,
      price_id: priceId || priceEn,
      whatsappMessage: waId,
      whatsappMessage_en: waEn,
    });
  }

  return packages.length > 0 ? packages : getDefaultPackagesList();
}

function buildPackageRow(pkg, index) {
  const titleId = pkg.title_id || pkg.title || "";
  const titleEn = pkg.title || translateIdToEn(titleId);
  const titleSecondaryId = pkg.titleSecondary_id || "";
  const titleSecondaryEn = pkg.titleSecondary || (titleSecondaryId ? translateIdToEn(titleSecondaryId) : "");
  const descId = pkg.description_id || pkg.description || "";
  const descEn = pkg.description || translateIdToEn(descId);
  const quoteId = pkg.quote_id || pkg.quote || "";
  const quoteEn = pkg.quote || translateIdToEn(quoteId);
  const priceId = pkg.price_id || pkg.price || "";
  const priceEn = pkg.price || translateIdToEn(priceId);
  const waId = pkg.whatsappMessage || "";
  const waEn = pkg.whatsappMessage_en || translateIdToEn(waId);

  return [
    pkg.id || "pkg-" + (index + 1),
    titleEn,
    titleId,
    titleSecondaryEn,
    titleSecondaryId,
    quoteEn,
    quoteId,
    descEn,
    descId,
    priceEn,
    priceId,
    waId,
    waEn,
  ];
}

function savePackagesData(packagesList) {
  if (!packagesList || !Array.isArray(packagesList)) {
    return createJsonResponse({ success: false, error: "packages array is required." });
  }

  const sheet = getPackagesSheet();
  sheet.clearContents();

  const rows = [PACKAGE_HEADERS];
  for (let i = 0; i < packagesList.length; i++) {
    rows.push(buildPackageRow(packagesList[i], i));
  }

  sheet.getRange(1, 1, rows.length, PACKAGE_HEADERS.length).setValues(rows);
  return createJsonResponse({
    success: true,
    message: "Packages updated successfully in Google Sheet.",
    count: packagesList.length,
  });
}

// ==========================================
// FAQS MODULE
// ==========================================

function getFaqsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("FAQs") || ss.getSheetByName("FAQ");
  if (!sheet) {
    sheet = ss.insertSheet("FAQs");
    seedDefaultFaqs(sheet);
  }
  return sheet;
}

function getFaqsData() {
  const sheet = getFaqsSheet();
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    seedDefaultFaqs(sheet);
    return getDefaultFaqsList();
  }

  const headers = data[0].map(function (h) {
    return String(h).trim().toLowerCase();
  });

  const qCol = headers.indexOf("question");
  const aCol = headers.indexOf("answer");
  const qEnCol = headers.indexOf("question_en");
  const aEnCol = headers.indexOf("answer_en");

  const faqs = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const question = String(row[qCol !== -1 ? qCol : 0] || "").trim();
    const answer = String(row[aCol !== -1 ? aCol : 1] || "").trim();
    if (question && answer) {
      const qEn =
        qEnCol !== -1 && row[qEnCol]
          ? String(row[qEnCol]).trim()
          : translateIdToEn(question);
      const aEn =
        aEnCol !== -1 && row[aEnCol]
          ? String(row[aEnCol]).trim()
          : translateIdToEn(answer);

      faqs.push({
        question: question,
        question_en: qEn,
        answer: answer,
        answer_en: aEn,
      });
    }
  }

  return faqs.length > 0 ? faqs : getDefaultFaqsList();
}

function saveFaqsData(faqsList) {
  if (!faqsList || !Array.isArray(faqsList)) {
    return createJsonResponse({ success: false, error: "faqs array is required." });
  }

  const sheet = getFaqsSheet();
  sheet.clearContents();

  const headers = ["question", "question_en", "answer", "answer_en"];
  const rows = [headers];

  for (let i = 0; i < faqsList.length; i++) {
    const item = faqsList[i];
    const q = item.question || "";
    const a = item.answer || "";
    const qEn = item.question_en || translateIdToEn(q);
    const aEn = item.answer_en || translateIdToEn(a);

    rows.push([q, qEn, a, aEn]);
  }

  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  return createJsonResponse({
    success: true,
    message: "FAQs updated successfully in Google Sheet.",
    count: faqsList.length,
  });
}

// ==========================================
// TESTIMONIALS MODULE
// ==========================================

function getTestimonialsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Testimonials") || ss.getSheetByName("Reviews");
  if (!sheet) {
    sheet = ss.insertSheet("Testimonials");
    seedDefaultTestimonials(sheet);
  }
  return sheet;
}

function getTestimonialsData() {
  const sheet = getTestimonialsSheet();
  const data = sheet.getDataRange().getValues();
  if (data.length < 2) {
    seedDefaultTestimonials(sheet);
    return getDefaultTestimonialsList();
  }

  const headers = data[0].map(function (h) {
    return String(h).trim().toLowerCase();
  });

  const nameCol = headers.indexOf("name");
  const roleCol = headers.indexOf("role");
  const hotelCol = headers.indexOf("hotel");
  const ratingCol = headers.indexOf("rating");
  const contentCol = headers.indexOf("content");
  const roleEnCol = headers.indexOf("role_en");
  const contentEnCol = headers.indexOf("content_en");

  const testimonials = [];
  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    const name = String(row[nameCol !== -1 ? nameCol : 0] || "").trim();
    const content = String(row[contentCol !== -1 ? contentCol : 4] || "").trim();
    if (!name || !content) continue;

    const ratingNum = parseInt(row[ratingCol !== -1 ? ratingCol : 3], 10);
    const role = String(row[roleCol !== -1 ? roleCol : 1] || "").trim();

    const roleEn =
      roleEnCol !== -1 && row[roleEnCol]
        ? String(row[roleEnCol]).trim()
        : translateIdToEn(role);

    const contentEn =
      contentEnCol !== -1 && row[contentEnCol]
        ? String(row[contentEnCol]).trim()
        : translateIdToEn(content);

    testimonials.push({
      name: name,
      role: role,
      role_en: roleEn,
      hotel: String(row[hotelCol !== -1 ? hotelCol : 2] || "").trim(),
      rating: isNaN(ratingNum) ? 5 : ratingNum,
      content: content,
      content_en: contentEn,
    });
  }

  return testimonials.length > 0 ? testimonials : getDefaultTestimonialsList();
}

function saveTestimonialsData(testimonialsList) {
  if (!testimonialsList || !Array.isArray(testimonialsList)) {
    return createJsonResponse({ success: false, error: "testimonials array is required." });
  }

  const sheet = getTestimonialsSheet();
  sheet.clearContents();

  const headers = ["name", "role", "role_en", "hotel", "rating", "content", "content_en"];
  const rows = [headers];

  for (let i = 0; i < testimonialsList.length; i++) {
    const item = testimonialsList[i];
    const role = item.role || "";
    const content = item.content || "";
    const roleEn = item.role_en || translateIdToEn(role);
    const contentEn = item.content_en || translateIdToEn(content);

    rows.push([
      item.name || "",
      role,
      roleEn,
      item.hotel || "",
      item.rating || 5,
      content,
      contentEn,
    ]);
  }

  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  return createJsonResponse({
    success: true,
    message: "Testimonials updated successfully in Google Sheet.",
    count: testimonialsList.length,
  });
}

// ==========================================
// SEEDING DEFAULTS
// ==========================================

function seedDefaultPackages(sheet) {
  const list = getDefaultPackagesList();
  const rows = [PACKAGE_HEADERS];

  for (let i = 0; i < list.length; i++) {
    rows.push(buildPackageRow(list[i], i));
  }
  sheet.getRange(1, 1, rows.length, PACKAGE_HEADERS.length).setValues(rows);
}

function seedDefaultFaqs(sheet) {
  const headers = ["question", "question_en", "answer", "answer_en"];
  const list = getDefaultFaqsList();
  const rows = [headers];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    rows.push([
      item.question,
      item.question_en || translateIdToEn(item.question),
      item.answer,
      item.answer_en || translateIdToEn(item.answer),
    ]);
  }
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
}

function seedDefaultTestimonials(sheet) {
  const headers = ["name", "role", "role_en", "hotel", "rating", "content", "content_en"];
  const list = getDefaultTestimonialsList();
  const rows = [headers];
  for (let i = 0; i < list.length; i++) {
    const t = list[i];
    rows.push([
      t.name,
      t.role,
      t.role_en || translateIdToEn(t.role),
      t.hotel,
      t.rating,
      t.content,
      t.content_en || translateIdToEn(t.content),
    ]);
  }
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
}

function initSpreadsheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  // Auth sheet
  let authSheet = ss.getSheetByName("Auth");
  if (!authSheet) {
    authSheet = ss.insertSheet("Auth");
    authSheet.appendRow(["email", "password", "name"]);
    authSheet.appendRow([
      "admin@laverie.com",
      "240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9",
      "Laverie Admin",
    ]);
  }

  // Packages sheet
  let pkgSheet = ss.getSheetByName("Packages");
  if (!pkgSheet) {
    pkgSheet = ss.insertSheet("Packages");
    seedDefaultPackages(pkgSheet);
  }

  // FAQs sheet
  let faqSheet = ss.getSheetByName("FAQs");
  if (!faqSheet) {
    faqSheet = ss.insertSheet("FAQs");
    seedDefaultFaqs(faqSheet);
  }

  // Testimonials sheet
  let testSheet = ss.getSheetByName("Testimonials");
  if (!testSheet) {
    testSheet = ss.insertSheet("Testimonials");
    seedDefaultTestimonials(testSheet);
  }

  // Outlets sheet
  let outletSheet = ss.getSheetByName("Outlets");
  if (!outletSheet) {
    outletSheet = ss.insertSheet("Outlets");
    seedDefaultOutlets(outletSheet);
  }

  // Products sheet
  let prodSheet = ss.getSheetByName("products") || ss.getSheetByName("Products");
  if (!prodSheet) {
    prodSheet = ss.insertSheet("products");
    seedDefaultProducts(prodSheet);
  }

  return "All 6 sheets (Auth, Packages, Outlets, FAQs, Testimonials, products) initialized successfully.";
}

// ==========================================
// PRODUCTS MODULE
// ==========================================

function getProductsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("products") || ss.getSheetByName("Products");
  if (!sheet) {
    sheet = ss.insertSheet("products");
    seedDefaultProducts(sheet);
  }
  return sheet;
}

function getProductsData() {
  try {
    const sheet = getProductsSheet();
    const data = sheet.getDataRange().getValues();
    if (data.length < 2) {
      seedDefaultProducts(sheet);
      return getDefaultProductsList();
    }

    const headers = data[0].map(function (h) {
      return String(h).trim().toLowerCase();
    });

    const idCol = headers.indexOf("id");
    const nameCol = headers.indexOf("name");
    const priceCol = headers.indexOf("price");

    const products = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      const name = String(row[nameCol !== -1 ? nameCol : 1] || "").trim();
      const id = String(row[idCol !== -1 ? idCol : 0] || "PROD-" + i).trim();
      const price = String(row[priceCol !== -1 ? priceCol : 2] || "").trim();

      if (!name && !id && !price) continue;

      products.push({
        id: id || "PROD-" + i,
        name: name,
        price: price,
      });
    }

    return products.length > 0 ? products : getDefaultProductsList();
  } catch (err) {
    Logger.log("getProductsData error: " + err.toString());
    return getDefaultProductsList();
  }
}

function saveProductsData(productsList) {
  if (!productsList || !Array.isArray(productsList)) {
    return createJsonResponse({ success: false, error: "products array is required." });
  }

  const sheet = getProductsSheet();
  sheet.clearContents();

  const headers = ["id", "name", "price"];
  const rows = [headers];

  for (let i = 0; i < productsList.length; i++) {
    const prod = productsList[i];
    rows.push([
      prod.id || "PROD-" + (i + 1),
      prod.name || "",
      prod.price !== undefined && prod.price !== null ? String(prod.price) : "",
    ]);
  }

  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
  return createJsonResponse({
    success: true,
    message: "Products updated successfully in Google Sheet.",
    count: productsList.length,
  });
}

function seedDefaultProducts(sheet) {
  const headers = ["id", "name", "price"];
  const defaults = getDefaultProductsList();
  const rows = [headers];
  for (let i = 0; i < defaults.length; i++) {
    rows.push([defaults[i].id, defaults[i].name, defaults[i].price]);
  }
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
}

function getDefaultProductsList() {
  return [
    { id: "PROD-001", name: "Premium Canvas Laundry Bag", price: "Rp 75.000" },
    { id: "PROD-002", name: "Breathable Garment Dust Cover", price: "Rp 45.000" },
    { id: "PROD-003", name: "Artisan Fabric Care & Linen Spray 250ml", price: "Rp 65.000" },
    { id: "PROD-004", name: "Sneaker & Shoe Protection Travel Bag", price: "Rp 35.000" },
    { id: "PROD-005", name: "Delicate Wash Mesh Bag Set (3 Sizes)", price: "Rp 50.000" },
    { id: "PROD-006", name: "Luxury Wooden Suit Hanger (Set of 3)", price: "Rp 85.000" },
  ];
}

function getOutletsSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName("Outlets") || ss.getSheetByName("Locations");
  if (!sheet) {
    sheet = ss.insertSheet("Outlets");
    seedDefaultOutlets(sheet);
  }
  return sheet;
}

function getOutletsData() {
  try {
    const sheet = getOutletsSheet();
    const data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      seedDefaultOutlets(sheet);
      return getDefaultOutletsList();
    }
    const headers = data[0].map(h => String(h).trim().toLowerCase());
    const idIdx = headers.indexOf("id");
    const tabNameIdx = headers.indexOf("tabname");
    const nameIdx = headers.indexOf("name");
    const phoneIdx = headers.indexOf("phone");
    const descIdx = headers.indexOf("description");
    const addressIdx = headers.indexOf("address");
    const hoursIdx = headers.indexOf("openinghours");
    const dispatchIdx = headers.indexOf("dispatch");
    const mapsUrlIdx = headers.indexOf("mapsurl");
    const embedIdx = headers.indexOf("mapsembedurl");
    const waIdx = headers.indexOf("whatsappmessage");
    const statusIdx = headers.indexOf("status");

    const descEnIdx = headers.indexOf("description_en");
    const dispatchEnIdx = headers.indexOf("dispatch_en");
    const waEnIdx = headers.indexOf("whatsappmessage_en");

    const items = [];
    for (let i = 1; i < data.length; i++) {
      const row = data[i];
      if (!row[nameIdx !== -1 ? nameIdx : 2]) continue;

      const desc = String(row[descIdx !== -1 ? descIdx : 4] || "").trim();
      const dispatch = String(row[dispatchIdx !== -1 ? dispatchIdx : 7] || "").trim();
      const wa = String(row[waIdx !== -1 ? waIdx : 10] || "").trim();

      const descEn = descEnIdx !== -1 && row[descEnIdx] ? String(row[descEnIdx]).trim() : translateIdToEn(desc);
      const dispatchEn = dispatchEnIdx !== -1 && row[dispatchEnIdx] ? String(row[dispatchEnIdx]).trim() : translateIdToEn(dispatch);
      const waEn = waEnIdx !== -1 && row[waEnIdx] ? String(row[waEnIdx]).trim() : translateIdToEn(wa);

      items.push({
        id: String(row[idIdx !== -1 ? idIdx : 0] || `outlet-${i}`),
        tabName: String(row[tabNameIdx !== -1 ? tabNameIdx : 1] || "Location"),
        name: String(row[nameIdx !== -1 ? nameIdx : 2] || ""),
        phone: String(row[phoneIdx !== -1 ? phoneIdx : 3] || ""),
        description: desc,
        description_en: descEn,
        address: String(row[addressIdx !== -1 ? addressIdx : 5] || ""),
        openingHours: String(row[hoursIdx !== -1 ? hoursIdx : 6] || ""),
        dispatch: dispatch,
        dispatch_en: dispatchEn,
        mapsUrl: String(row[mapsUrlIdx !== -1 ? mapsUrlIdx : 8] || ""),
        mapsEmbedUrl: String(row[embedIdx !== -1 ? embedIdx : 9] || ""),
        whatsappMessage: wa,
        whatsappMessage_en: waEn,
        status: String(row[statusIdx !== -1 ? statusIdx : 11] || "Active"),
      });
    }
    return items.length > 0 ? items : getDefaultOutletsList();
  } catch (err) {
    return getDefaultOutletsList();
  }
}

function saveOutletsData(outletsList) {
  try {
    if (!Array.isArray(outletsList) || outletsList.length === 0) {
      return createJsonResponse({ success: false, error: "Empty or invalid outlets list." });
    }
    const sheet = getOutletsSheet();
    sheet.clearContents();

    const headers = [
      "id",
      "tabName",
      "name",
      "phone",
      "description",
      "description_en",
      "address",
      "openingHours",
      "dispatch",
      "dispatch_en",
      "mapsUrl",
      "mapsEmbedUrl",
      "whatsappMessage",
      "whatsappMessage_en",
      "status"
    ];

    const rows = [headers];
    outletsList.forEach((o, idx) => {
      const desc = o.description || "";
      const dispatch = o.dispatch || "";
      const wa = o.whatsappMessage || "";

      rows.push([
        o.id || `outlet-${idx + 1}`,
        o.tabName || "",
        o.name || "",
        o.phone || "",
        desc,
        o.description_en || translateIdToEn(desc),
        o.address || "",
        o.openingHours || "",
        dispatch,
        o.dispatch_en || translateIdToEn(dispatch),
        o.mapsUrl || "",
        o.mapsEmbedUrl || "",
        wa,
        o.whatsappMessage_en || translateIdToEn(wa),
        o.status || "Active"
      ]);
    });

    sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
    return createJsonResponse({
      success: true,
      message: "Outlets updated successfully.",
      count: outletsList.length,
    });
  } catch (err) {
    return createJsonResponse({ success: false, error: err.toString() });
  }
}

function seedDefaultOutlets(sheet) {
  const headers = [
    "id",
    "tabName",
    "name",
    "phone",
    "description",
    "description_en",
    "address",
    "openingHours",
    "dispatch",
    "dispatch_en",
    "mapsUrl",
    "mapsEmbedUrl",
    "whatsappMessage",
    "whatsappMessage_en",
    "status"
  ];
  const list = getDefaultOutletsList();
  const rows = [headers];
  list.forEach(o => {
    rows.push([
      o.id,
      o.tabName,
      o.name,
      o.phone || "",
      o.description,
      o.description_en || translateIdToEn(o.description),
      o.address,
      o.openingHours,
      o.dispatch,
      o.dispatch_en || translateIdToEn(o.dispatch),
      o.mapsUrl,
      o.mapsEmbedUrl,
      o.whatsappMessage,
      o.whatsappMessage_en || translateIdToEn(o.whatsappMessage),
      o.status
    ]);
  });
  sheet.getRange(1, 1, rows.length, headers.length).setValues(rows);
}

function getDefaultOutletsList() {
  return [
    {
      id: "outlet-pik",
      tabName: "PIK, Jakarta",
      name: "Laverie Premium Laundry PIK",
      phone: "+62 811-1907-8899",
      description: "Conveniently situated in Pantai Indah Kapuk (PIK). Drop off your garments or coordinate express hotel lobby and villa pickup.",
      address: "Pantai Indah Kapuk, Jakarta Utara, DKI Jakarta",
      openingHours: "07:30 AM - 21:00 PM Daily (Express cutoff 10:00 AM)",
      dispatch: "Available for hotels, villas, and residences around PIK & North Jakarta",
      mapsUrl: "https://maps.app.goo.gl/aAEsvnwHZAUsbqmq9",
      mapsEmbedUrl: "https://maps.google.com/maps?q=Laverie%20Premium%20Laundry%20PIK&t=&z=16&ie=UTF8&iwloc=&output=embed",
      whatsappMessage: "Hello Laverie Premium Laundry PIK! I want to ask about your laundry services and pickup.",
      status: "Active",
    },
    {
      id: "outlet-seminyak",
      tabName: "Seminyak, Bali",
      name: "Laverie Suite & Villa Hub Seminyak",
      phone: "+62 812-3890-1234",
      description: "Dedicated express valet and gentle fabric sanitization hub catering to luxury villas and hotel suites across Seminyak & Kerobokan.",
      address: "Jl. Kayu Aya, Seminyak, Kuta, Badung, Bali",
      openingHours: "07:00 AM - 22:00 PM Daily (Express cutoff 10:00 AM)",
      dispatch: "Daily concierge collection across Seminyak, Petitenget & Legian",
      mapsUrl: "https://maps.google.com/?q=Seminyak+Bali",
      mapsEmbedUrl: "https://maps.google.com/maps?q=Seminyak%20Bali&t=&z=15&ie=UTF8&iwloc=&output=embed",
      whatsappMessage: "Hello Laverie Suite & Villa Hub Seminyak! I want to ask about your laundry services and pickup.",
      status: "Active",
    },
    {
      id: "outlet-canggu",
      tabName: "Canggu, Bali",
      name: "Laverie Eco Atelier Canggu",
      phone: "+62 813-5300-5678",
      description: "Our sustainable ozone-wash studio serving digital nomads, resident villas, and travelers throughout the Batu Bolong and Berawa coastal enclaves.",
      address: "Jl. Pantai Batu Bolong, Canggu, Kuta Utara, Badung, Bali",
      openingHours: "08:00 AM - 20:00 PM Daily",
      dispatch: "Doorstep pickup covering Berawa, Batu Bolong & Pererenan",
      mapsUrl: "https://maps.google.com/?q=Canggu+Bali",
      mapsEmbedUrl: "https://maps.google.com/maps?q=Canggu%20Bali&t=&z=15&ie=UTF8&iwloc=&output=embed",
      whatsappMessage: "Hello Laverie Eco Atelier Canggu! I want to ask about your laundry services and pickup.",
      status: "Active",
    },
  ];
}

function getDefaultPackagesList() {
  return [
    {
      id: "premium-kilo",
      title: "Everyday Essentials",
      title_id: "Everyday Essentials",
      titleSecondary: "Premium Kilo",
      titleSecondary_id: "Premium Kilo",
      description:
        "Designed for the rhythm of everyday life, our Premium Kilo service brings thoughtful care to the clothes you wear most. Each piece is treated with attention to cleanliness, freshness, and comfort, leaving your everyday wardrobe feeling beautifully refreshed.",
      description_id:
        "Dirancang untuk ritme keseharian Anda, layanan Premium Kilo menghadirkan perawatan penuh perhatian untuk pakaian yang paling sering Anda kenakan. Setiap helai dirawat dengan fokus pada kebersihan, kesegaran, dan kenyamanan, menjadikan busana harian Anda terasa segar kembali.",
      quote:
        "Because everyday essentials deserve more than just a wash — they deserve care that makes every day feel a little more effortless.",
      quote_id:
        "Karena pakaian harian Anda layak mendapatkan lebih dari sekadar dicuci — mereka berhak atas perawatan yang membuat setiap hari terasa lebih ringan.",
      price: "Start from 15K per Kilo (minimum order 3 Kilograms)",
      price_id: "Mulai dari 15K per Kilo (minimum order 3 Kilogram)",
      whatsappMessage:
        "Halo Laverie! Saya tertarik untuk konsultasi dan memesan layanan 01 / Premium Kilo (Everyday Essentials).",
      whatsappMessage_en:
        "Hello Laverie! I would like to inquire and book the 01 / Premium Kilo (Everyday Essentials) service.",
    },
    {
      id: "delicates",
      title: "The Delicates",
      title_id: "The Delicates",
      description:
        "Some garments call for a different kind of attention. Our Delicates service is thoughtfully designed for pieces that require a gentler approach, from delicate fabrics to treasured wardrobe essentials. Each garment receives individual attention, with careful handling and considered treatment to preserve its texture, character, and natural elegance.",
      description_id:
        "Beberapa pakaian membutuhkan perhatian yang berbeda. Layanan Delicates kami dirancang secara khusus untuk busana yang membutuhkan pendekatan lebih lembut, mulai dari bahan kain halus hingga pakaian kesayangan Anda. Setiap helai ditangani secara individual dengan teknik cermat untuk menjaga tekstur, karakter, dan keanggunan alaminya.",
      quote: "Because the pieces you value deserve care beyond the ordinary.",
      quote_id:
        "Karena pakaian berharga Anda layak mendapatkan perawatan di luar yang biasa.",
      price: "Start from 35,000",
      price_id: "Mulai dari 35.000",
      whatsappMessage:
        "Halo Laverie! Saya ingin konsultasi dan memesan layanan 02 / Delicates (The Delicates).",
      whatsappMessage_en:
        "Hello Laverie! I would like to inquire and book the 02 / Delicates (The Delicates) service.",
    },
    {
      id: "bedlinen",
      title: "The Linen Collection",
      title_id: "The Linen Collection",
      titleSecondary: "Bedlinen",
      titleSecondary_id: "Bedlinen",
      description:
        "A restful home begins with the comfort of beautifully cared-for linens. From bed sheets to duvet covers and pillowcases, each piece receives thoughtful cleaning and attentive finishing to restore its freshness, softness, and inviting feel. With a considered approach to every detail, we bring renewed comfort to your personal sanctuary, making every return to rest feel effortlessly special.",
      description_id:
        "Kenyamanan istirahat di rumah berawal dari sprei dan linen yang dirawat dengan sempurna. Dari sprei, duvet cover, hingga sarung bantal, setiap helai dibersihkan dan diselesaikan dengan penuh perhatian untuk mengembalikan kesegaran, kelembutan, dan rasa nyaman. Kami menghadirkan kembali kenyamanan pada ruang istirahat pribadi Anda.",
      quote: "Because true comfort is found in the little things.",
      quote_id:
        "Karena kenyamanan sejati berawal dari hal-hal kecil yang dirawat dengan baik.",
      price: "Start from 50K per piece",
      price_id: "Mulai dari 50K per helai",
      whatsappMessage:
        "Halo Laverie! Saya ingin konsultasi dan memesan layanan 03 / Bedlinen (The Linen Collection).",
      whatsappMessage_en:
        "Hello Laverie! I would like to inquire and book the 03 / Bedlinen (The Linen Collection) service.",
    },
    {
      id: "recoloring",
      title: "Color Revival",
      title_id: "Color Revival",
      titleSecondary: "Recoloring",
      titleSecondary_id: "Recoloring",
      description:
        "Some pieces are simply too special to let go. Our Recoloring service offers a thoughtful way to bring renewed life to garments that have lost their original vibrancy, restoring depth and richness to their color. Through a careful recoloring process, we help refresh the appearance of your cherished pieces while preserving what makes them worth keeping.",
      description_id:
        "Beberapa pakaian terlalu berharga untuk dilepaskan begitu saja. Layanan Recoloring kami menawarkan cara terbaik untuk mengembalikan kehidupan pada busana yang telah memudar, memulihkan kedalaman dan kekayaan warnanya. Melalui proses pewarnaan ulang yang presisi, kami memperbarui tampilan pakaian kesayangan Anda tanpa menghilangkan kenangan berharga di setiap seratnya.",
      quote:
        "A new expression of color, with the same memories woven into every thread.",
      quote_id:
        "Ekspresi warna yang baru, dengan kenangan yang tetap hidup di setiap jalinan benang.",
      price: "Start from 80K per piece",
      price_id: "Mulai dari 80K per helai",
      whatsappMessage:
        "Halo Laverie! Saya ingin konsultasi dan memesan layanan 04 / Recoloring (Color Revival).",
      whatsappMessage_en:
        "Hello Laverie! I would like to inquire and book the 04 / Recoloring (Color Revival) service.",
    },
    {
      id: "shoepreme",
      title: "Shoe & Bag Atelier",
      title_id: "Shoe & Bag Atelier",
      titleSecondary: "Shoepreme",
      titleSecondary_id: "Shoepreme",
      description:
        "Some of your most treasured pieces deserve attention beyond everyday care. Through our collaboration with Shoepreme, we bring specialized care to your shoes and bags, treating each piece with an understanding of its material, craftsmanship, and character. From gentle cleaning to thoughtful restoration, every process is approached with precision and attention to detail, helping preserve the beauty and extend the life of the pieces you love.",
      description_id:
        "Beberapa koleksi paling berharga Anda berhak mendapatkan perhatian di luar perawatan biasa. Melalui kolaborasi eksklusif kami bersama Shoepreme, kami menghadirkan perawatan khusus untuk sepatu dan tas Anda, memperlakukan setiap item dengan pemahaman mendalam atas material dan keahlian buatannya. Dari pembersihan lembut hingga restorasi menyeluruh, membantu merawat keindahan dan memperpanjang masa pakai barang kesayangan Anda.",
      quote: "Because exceptional care should never stop at your wardrobe.",
      quote_id:
        "Karena perawatan istimewa tidak seharusnya berhenti hanya pada pakaian Anda.",
      price: "Start from 100K per pair",
      price_id: "Mulai dari 100K per pasang",
      whatsappMessage:
        "Halo Laverie! Saya ingin konsultasi dan memesan layanan 05 / Shoe & Bag Atelier bersama Shoepreme.",
      whatsappMessage_en:
        "Hello Laverie! I would like to inquire and book the 05 / Shoe & Bag Atelier in collaboration with Shoepreme.",
    },
  ];
}

function getDefaultFaqsList() {
  return [
    {
      question: "How does the same-day 12-hour hotel express laundry work?",
      answer: "Place your booking via WhatsApp or hotel concierge before 10:00 AM. Our team picks up your laundry bag directly from your hotel front desk or room lobby, meticulously processes and steams your garments, and delivers them back fresh and sealed the same evening before 10:00 PM.",
    },
    {
      question: "Do you offer doorstep pickup for private residences and villas?",
      answer: "Yes! While our 12-hour express was designed with partner hotels and travelers in mind, we also service private residences, apartments, and villas within our delivery perimeter. Regular and express turnaround slots are available daily.",
    },
    {
      question: "How do you handle delicate fabrics, designer wear, and suits?",
      answer: "Garments categorized under our Delicate & Premium care receive individual care labels inspection, cold ozone sanitization, pH-neutral eco detergents, and delicate steam pressing on hangers with breathable dust covers to protect fiber integrity.",
    },
    {
      question: "What are the payment methods accepted?",
      answer: "We support seamless digital payments including Indonesian QRIS (GoPay, OVO, Dana, BCA Mobile), Bank Transfer, Credit/Debit cards, and room billing charge agreements for partner hotel guests.",
    },
    {
      question: "What is the minimum order quantity for laundry pickup?",
      answer: "Our minimum pickup order is 3 KG for standard wash & fold, or a minimum order value of Rp 50.000 for express or delicate piece-rate dry clean services.",
    },
  ];
}

function getDefaultTestimonialsList() {
  return [
    {
      name: "Marcus Vance",
      role: "Business Traveler & Hotel Guest",
      hotel: "The Seminyak Suite Hotel",
      rating: 5,
      content: "Handed my suit and shirts to the front desk at 9:30 AM before my meetings. By 7 PM when I returned to the hotel, everything was neatly hung in dust bags, steamed to perfection, and smelled wonderful. Exceptional service!",
    },
    {
      name: "Sophia Chen",
      role: "Digital Nomad & Villa Resident",
      hotel: "Canggu Eco Villas",
      rating: 5,
      content: "Finding a laundry service that genuinely respects delicate fabrics and silks is rare. Laverie’s packaging and detergent quality blew me away. Best laundry experience in Bali by far.",
    },
    {
      name: "David & Claire Miller",
      role: "Holiday Getaway Travelers",
      hotel: "Alila Resort & Villas",
      rating: 5,
      content: "We didn't want to fly back with a suitcase full of dirty holiday clothes. Laverie picked up our luggage bags directly from our resort reception and delivered everything fresh and compact. Worth every Rupiah!",
    },
  ];
}

function hashSha256(value) {
  const rawHash = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    value,
    Utilities.Charset.UTF_8
  );
  let txtHash = "";
  for (let j = 0; j < rawHash.length; j++) {
    let hashVal = rawHash[j];
    if (hashVal < 0) hashVal += 256;
    let byteString = hashVal.toString(16);
    if (byteString.length === 1) byteString = "0" + byteString;
    txtHash += byteString;
  }
  return txtHash;
}

function createJsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON
  );
}
